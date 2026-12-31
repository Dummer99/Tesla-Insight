# ADR-0014 真实 TeslaMate API / Webhook 通道联调

- 状态：已接受
- 日期：2026-12-31
- 决策者：架构负责人（本项目单人维护）

## 背景

实时车辆状态与远程命令依赖外部 TeslaMate HTTP API（`TESLAMATE_API_URL` / `TESLAMATE_API_TOKEN`），告警推送依赖飞书/企业微信 Webhook（`FEISHU_WEBHOOK_URL` / `WECOM_WEBHOOK_URL`）。此前仅有客户端与推送实现，缺少配置可见性与联调入口，且告警规则启用的通道未用于筛选推送目标（规则只开飞书时仍会推企业微信）。

## 决策

1. **通道诊断与测试模块（`modules/channel`，`/api/v1/channels`）**
   - `GET /channels/status`：只读返回 TeslaMate API 是否配置、**仅主机名**、令牌是否配置、远程命令开关、告警任务间隔（15 分钟）与已配置的推送通道；**绝不返回 Webhook 路径、Token 或完整 URL**。
   - `POST /channels/test`（`{ kind: 'teslamate_api' | 'feishu' | 'wecom', carId? }`）：
     - `teslamate_api`（需 carId）：通过既有 `TeslaMateApiClient.getVehicleStatus` 真实读取车辆状态（10s 超时），返回 `{ ok, latencyMs, message }`，失败映射为可读消息（如「TeslaMate API 请求超时」）；
     - `feishu` / `wecom`：向对应已配置 Webhook 真实发送一条测试消息（`sendWebhookTest`，5s 超时）；解析飞书 `code` / 企微 `errcode` / 企微 `StatusCode`，非 0 视为业务失败；未配置返回明确提示。
   - 路由走 `requirePermission('channel:read' / 'channel:write')`（启用登录后由单账号通配权限通过）。
2. **Webhook 通道按告警规则筛选（修复）**
   - 新增纯函数 `selectWebhookTargets(channels, targets)`：按 `alert_rules.channels` 中包含的 `feishu` / `wecom` 与已配置目标求交集；`evaluateAlerts` 仅在交集非空时调用 `notifyAlert`，避免规则未启用某通道仍推送。
3. **配置边界**
   - 凭据仍只来自环境变量（`config/env.ts` 已校验 URL 格式）；模型层不做自动重试，避免远程命令重复执行；状态页每次在客户端请求时实时计算（无需缓存）。
   - TeslaMate API 端点沿用既有客户端约定：`GET /api/v1/cars/{id}/status`、`POST /api/v1/cars/{id}/command/{command}`（Bearer Token）；本阶段不接入 TeslaMate 出站 Webhook 的入站接收器（无业务事件需要入库，避免新增写入口），如需接入另行 ADR。
4. **前端「通道联调」卡（设置页）**
   - 展示 TeslaMate API / 飞书 / 企业微信三行：配置状态、脱敏主机名、令牌/开关说明、内联测试结果（✓/✗ + 延迟 ms）与「测试连接 / 发送测试」按钮；未配置时按钮禁用并给出对应环境变量名；测试结果通过 Toast 与行内文本反馈。

## 备选方案与放弃原因

- 仅靠环境变量排查而不提供测试入口：远程不可达/Key 错误/Webhook 路径错误难以定位，放弃。
- 在 `/channels/status` 返回完整 Webhook URL 方便复制：会泄露带密钥的路径给所有已登录请求日志与页面，放弃（只给主机名）。
- 自动轮询测试上游：会产生外部请求与告警，改为用户主动触发，放弃自动探测。
- 引入 TeslaMate Webhook 入站：需要额外鉴权入口与事件模型，当前应用内告警已覆盖需求，放弃。

## 影响（架构 / 数据 / 性能 / 安全）

- 数据：无新增表/迁移；测试不写审计日志（不涉及车辆控制）。
- 性能：测试接口仅用户触发；TeslaMate API 10s 超时、Webhook 5s 超时。
- 安全：不暴露 URL 路径/Token；测试请求只在已登录（或本地模式）并具备 `channel:write` 权限时发出；`.env.example` 已列明配置项。
- 验证：单测覆盖 `selectWebhookTargets`、`sendWebhookTest`（成功 / 业务错误码 / HTTP 错误 / 未配置）与 `testChannel`（注入上游客户端 / fetch）；端到端以本地 Mock HTTP 服务模拟 TeslaMate API 与飞书 Webhook 完成真实请求联调（含鉴权头断言）。

## 落地与回滚

增量实现；回滚移除 `channel` 路由与设置卡片即可。告警通道筛选属于缺陷修复，保留。
