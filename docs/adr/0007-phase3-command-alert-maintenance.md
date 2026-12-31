# ADR-0007 阶段三（P2）后端：远程命令、告警提醒与保养记录

- 状态：已接受
- 日期：2026-12-30
- 决策者：架构负责人（本项目单人维护）

## 背景

按路线图阶段三需要落地：远程命令（M2，规范 §5.10）、提醒推送（M9）、保养/保险/年检记录（M10 边界内手工录入）。涉及 `app` schema 新表（附录 B 已预列：`command_logs`、`alert_rules`、`alerts`、`maintenance_records`）、新的业务模块 `command` / `alert` / `maintenance`（模块清单 §3.1 需补充 `maintenance`）以及推送通道基础设施。

## 决策

1. **迁移 `20261230030000_phase3_alert_command_maintenance`**：在 `app` schema 新建 `command_logs`、`alert_rules`、`alerts`、`maintenance_records`（均无外键、逻辑关联 `car_id`）。
2. **`command` 模块**（白名单 9 条：lock/unlock/climate_on/climate_off/set_charge_limit/start_charging/stop_charging/flash/honk）：
   - 开关：`FEATURE_REMOTE_COMMAND` 默认 `false`，关闭时返回 `REMOTE_COMMAND_DISABLED`（403）且仍写审计；
   - 权限码：危险命令（unlock/flash/honk）使用独立权限码 `command:<name>`，其余 `command:execute`；读取目录/日志用 `command:read`；
   - 幂等：`idempotencyKey` 在 `(carId, command, key)` 30 秒窗口内重复提交返回 `CONFLICT`（409），进程内去重表；
   - 危险命令执行前调用 TeslaMate API `GET /cars/{id}/status` 记录 `preState` 并随审计留存；
   - 上游：`infra/teslamate-api` 新增 `sendCommand`（`POST /api/v1/cars/{id}/command/{command}`，超时 30s）；客户端延迟构造，未配置上游不影响参数/权限/开关校验与审计；
   - 审计：每次尝试（含 rejected / timeout / failed）写 `app.command_logs`（request_id、command、params、result、error_code、duration_ms、actor、source_ip）。
3. **鉴权脚手架（§5.9）**：在正式登录接入前，`middlewares/permission.ts` 提供 `attachLocalAuth`（单用户本地主体，通配权限）、`requirePermission(code)` 与 `assertPermission(req, code)`；接入登录后只需替换 `attachLocalAuth`，权限码声明与校验链路保持不变。
4. **`alert` 模块**：
   - 规则目录固定 7 条：`LOW_BATTERY`、`CHARGING_INCOMPLETE`、`LONG_PARKED`、`SOH_DROP`、`MAINTENANCE_DUE`、`INSURANCE_EXPIRY`、`INSPECTION_EXPIRY`；默认阈值在代码中定义，`app.alert_rules` 仅保存覆盖值（enabled/threshold/channels）；
   - 评估为纯函数 `evaluateAlertRules(context, rules)`（便于单测），上下文由 `alert/context.sql`（最近位置/电量、最近行程、未闭环充电）+ Prisma（SOH 样本、标称续航、保养记录）聚合；
   - 去重：同一规则 24 小时内已产生过告警（含已确认）不重复创建；新建后按规则通道（feishu/wecom）调用 Webhook；
   - 触发方式：进程内任务每 15 分钟（启动即跑一次）+ `POST /alerts/evaluate` 手动触发；
   - 通知：`infra/notifier/webhook.ts` 支持飞书 / 企业微信群机器人（`FEISHU_WEBHOOK_URL`、`WECOM_WEBHOOK_URL`，均未配置时为空操作，单通道失败不影响其他通道与落库）；
   - 未实现规则：`FORGOT_LOCK`（需 TeslaMate API 实时锁车状态且车辆常在线，暂缓）、`FORGOT_CHARGE`（依赖 geofence 配置，与电价/围栏配置一并处理）。
5. **`maintenance` 模块**（新增，需纳入 §3.1 模块清单）：`GET/POST/PUT/DELETE /maintenance?carId=`，类型 `maintenance | insurance | inspection | other`，字段含到期日 `dueAt` 与到期里程 `dueOdometerKm`；供 `alert` 模块通过 `index.ts` 公共出口读取。
6. **M8 统计报表**：`stats` 模块新增 `GET /stats/report`（周报/月报，含上期对比、能耗之最、成本分析、碳减排、在线率/停放时长）、`GET /stats/trend`（日/周/月粒度）、`GET /stats/export/drives.csv` 与 `/export/charges.csv`（UTF-8 BOM，单次 ≤ 5000 行）；新增指标 `cost.per_km`、`carbon.saved`、`state.online_rate`、`state.idle_hours` 纯函数与单测。

## 备选方案与放弃原因

- 推送直接内嵌在 alert service：难以复用与单测，抽出 `infra/notifier`。
- 维护记录并入 `alert` 模块路由：语义混杂，独立 `maintenance` 模块更清晰（按 §8.3 新增模块走 ADR）。
- 幂等表落 Redis：当前单进程自用，进程内 Map + 30s TTL 足够；多实例时再迁移。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 架构：新增 `command`、`alert`、`maintenance` 三个模块与 `infra/notifier`，均遵守单向依赖与 `index.ts` 公共出口；`alert → maintenance`、`command → teslamate-api` 通过公共出口。
- 数据：四张新表位于 `app` schema（`tesla_app` 角色持有）；`command_logs` 建议按月清理历史（MVP 未自动清理）；`alerts` 由 24h 去重控制增长。
- 性能：告警评估单次约 2–3 个远程查询 + 本地 Prisma 查询；命令执行受上游 30s 超时约束。
- 安全：远程命令默认关闭；危险命令独立权限码 + 状态前置校验 + 全量审计；Webhook 仅出站 HTTPS POST，不含凭据。

## 落地与回滚

迁移已应用；回滚可删除三组路由、停止两个任务并 `DROP TABLE app.command_logs, app.alert_rules, app.alerts, app.maintenance_records`，不影响 TeslaMate 数据。
