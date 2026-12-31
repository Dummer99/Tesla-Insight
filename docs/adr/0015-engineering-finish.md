# ADR-0015 工程收尾（物化快照、轨迹预计算、同步状态、可选 Redis、覆盖率、G14 OpenAPI、E2E 与 CI）

- 状态：已接受
- 日期：2026-12-31
- 决策者：架构负责人（本项目单人维护）

## 背景

功能开发完成后需补齐工程化短板：物化视图 `mv_daily_stats`/`mv_hourly_stats` 与定时刷新、`drive_tracks` 预计算、`sync_state`、覆盖率 ≥70%（metric ≥90%）、G14 OpenAPI 契约检查、前端 E2E、真实 CI，以及可选 Redis 缓存。

## 决策

### 1. 物化快照（`app.mv_daily_stats` / `app.mv_hourly_stats`）
- **权限事实**：实测 `tesla_app` 角色对 `public` 表无 SELECT 权限（`has_table_privilege=false`），角色分离红线不允许扩大其读权限；因此**无法**在 `app` schema 建立读取 `public` 的 PostgreSQL `MATERIALIZED VIEW`。
- 采用**物化快照表**（同名 `app.mv_daily_stats` / `app.mv_hourly_stats`，Prisma 模型 `MvDailyStat` / `MvHourlyStat`，迁移 `20261230070000_engineering_finish`）：同步任务经只读连接（`teslamate_ro`）执行 `sync/mv-daily.sql`、`sync/mv-hourly.sql` 聚合（Asia/Shanghai 本地日/小时；行程 + 充电次数/电量/直流数），再以 `tesla_app` 在事务内全量重建该车行。
- 定时刷新：`sync.job` 按 `SYNC_REFRESH_INTERVAL_MINUTES`（默认 15）启动时与周期执行；`POST /api/v1/sync/refresh?carId=` 支持手动刷新；刷新后失效 `insight:stats:`、`insight:overview:` 缓存。
- 读取接入：总览近 7 日里程优先读取物化快照（`getMvDailyRange`），无快照时回退原实时 SQL；`GET /api/v1/sync/status?carId=` 返回快照行数、刷新时间、缓存后端与任务状态。

### 2. `drive_tracks` 预计算
- `app.drive_tracks`（`drive_id` 主键、`car_id`、`signature`、`payload jsonb`）保存完整 `DriveDetail` 计算快照（去除标注 `tags`/`note`）。
- 签名 = `定位点数 : 最大 position id : 最后定位时间 : 车辆可用容量(usableKwhNew)`（`sync/drive-track-signature.sql`，只读小查询）。`getDriveDetail` 先比对签名，命中直接合并标注返回（免去远程 `positions` 明细拉取与 LTTB/轨迹重算）；未命中按原流程计算并回写快照；容量配置变化自动令签名失配。写入失败仅告警不影响请求，标注不写入快照（读取时合并最新 `app.drive_annotations`）。

### 3. `sync_state` 与同步模块
- `app.sync_state`（key 主键、task、car_id、status、message、duration_ms、cursor、last_success_at、updated_at）：记录 `mv_refresh`、`battery_snapshot`、`alert_eval`；`battery.job`、`alert.job` 每车单独 try/catch 并记录成功/失败与耗时；`recordSyncState` 失败只记日志。
- 设置页新增「同步与物化快照」卡：展示缓存后端（Redis/本地 LRU）、快照行数与时间、各任务状态与耗时、手动刷新按钮。

### 4. 可选 Redis 缓存
- `REDIS_URL` 环境变量（仅本地 gitignored `.env`，不入库、不打印）；未配置/不可达时静默降级进程内 LRU，连接失败 30 秒内不重试；单测环境（`NODE_ENV=test`）禁用外部连接保证确定性。
- `infra/cache` 统一出口扩展异步读写：`cached()` 先本地 LRU → Redis → loader，写回本地与 Redis（PX TTL）；前缀失效同步清本地并异步 `SCAN MATCH prefix* + DEL`；退出时 `closeRedisCache()`。业务层不直接依赖 Redis 客户端。

### 5. 覆盖率门禁（`pnpm check:coverage`）
- 使用 `@vitest/coverage-v8`，统计范围为核心业务规则与基础设施层（`modules/metric`、`auth/channel/charging-cost.tou/location.stay/alert.rules/stats 纯函数/drive.downsample`、`common/utils`、`infra/auth|notifier|cache`、`permission/error-handler` 中间件）；HTTP 路由装配、controller、repository 与外部 IO 适配由真实数据与 E2E 覆盖，不计入该口径（已在 `apps/api/vitest.config.ts` 显式声明）。
- 阈值：全局行覆盖率 ≥ 70%，`modules/metric` 行覆盖率 ≥ 90%；脚本读取 coverage-summary.json 计算并打印语句/函数/分支供参考，不达标失败。当前实测全局 ~90%、metric 100%。

### 6. G14 OpenAPI 契约检查（`pnpm check:openapi`）
- `scripts/openapi-routes.mjs` 扫描 `routes/index.ts` 挂载表 + 各模块 `*.routes.ts` + 直接路由得到 Express 路由集合；`scripts/generate-openapi.mjs` 生成 `docs/openapi.json`（OpenAPI 3.1，路径含 `/api/v1`，所有共享 DTO 导出类型进入 `components.schemas` 并以 `x-shared-type` 标注）。
- `scripts/check-openapi.mjs` 校验：路由集合与 OpenAPI paths 完全一致（未挂载路由器/缺失/多余均报错）、操作含 tags/summary/成功响应与路径参数、`$ref` 可解析、`x-shared-type` 与 `packages/shared/src/types/dto.ts` 导出类型集合完全一致。`pnpm gate` 已包含该检查。

### 7. 前端 E2E 与真实 CI
- `scripts/e2e/mock-api.mjs`：进程内模拟 API + 托管 `apps/web/dist`（SPA 回退），覆盖全部页面所需 DTO（含分析/电池/地图/电价/通道/同步）；`scripts/e2e/run-e2e.mjs` 以最小 CDP 客户端驱动本机无头 Chrome（无额外依赖），8 个场景：总览壳层、行程回放/对比、充电分析卡、电池习惯评分、统计年报/趋势粒度/温度区间/油费等效、车辆停留点命名、设置三档电价/通道联调/物化快照刷新、移动端底部导航。
- `.github/workflows/ci.yml`：gate 覆盖 G01–G14（含 OpenAPI 与覆盖率），增加 Chrome 安装与 `pnpm e2e` 步骤；保留 gitleaks 密钥扫描。

## 备选方案与放弃原因

- 在 `app` schema 建 PostgreSQL 物化视图直接读 `public`：`tesla_app` 无 `public` SELECT 权限，授权会破坏角色分离红线（ADR-0006/治理红线 9），放弃。
- 修改 `public` 或新增 `MATERIALIZED VIEW` 以 `postgres` 超级用户创建：需要额外凭据与运维依赖，且刷新权限复杂，放弃。
- 每请求实时计算轨迹：远程链路逐行/列式拉取耗时明显，预计算后命中只需一次轻量签名查询，放弃实时。
- 让 Redis 成为强依赖：个人部署可能无 Redis，Redis 失败应降级不阻断，放弃强依赖；同理不直接在业务层使用 Redis SDK。
- 覆盖率为凑数把测试目录/生成文件纳入统计：显式声明统计口径并排除路由/仓储 IO 层，放弃虚高统计。
- 引入 Playwright/Cypress 依赖：体积与浏览器下载成本高，复用系统 Chrome + 原生 CDP 即可覆盖冒烟场景，放弃重依赖。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 数据：新增 4 张 `app` 表（迁移 `20261230070000_engineering_finish`），均不建 public 外键；无 `public` 写入。
- 性能：物化快照刷新为服务端聚合（返回行数 ≤ 数千），按 15 分钟周期执行；概览与轨迹详情命中快照可显著降低远程查询次数；Redis 命中为毫秒级，失败自动回退。
- 运维：新增 `pnpm openapi:generate`、`pnpm check:openapi`、`pnpm check:coverage`、`pnpm e2e`；`REDIS_URL`、`SYNC_REFRESH_INTERVAL_MINUTES` 可在 `src/.env` 配置；CI 覆盖完整门禁 + E2E。
- 安全：Redis 连接串仅存 `.env`（gitignored），状态接口仅返回是否配置/就绪，不暴露地址与口令；测试环境禁用外部 Redis 连接。

## 落地与回滚

迁移已应用；回滚删除 sync 模块路由、定时任务、`drive_tracks` 读取分支与 4 张 app 表即可，既有功能自动回退实时查询；Redis 仅删除 `REDIS_URL` 即回到本地 LRU。
