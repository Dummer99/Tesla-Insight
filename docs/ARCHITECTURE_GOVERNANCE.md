# Tesla Insight —— 架构规范与代码门禁基线

- 文档版本：v1.0（生效）
- 更新日期：2026-12-30
- 适用范围：`src/apps/api`、`src/apps/web`、`src/packages/*`、`src/scripts`、CI/CD、`docs`
- 技术栈：Express 5 + TypeScript + Prisma + `@prisma/adapter-pg` + Zod；Vue 3 `<script setup>` + Vite + Pinia + Vue Router + Axios + ECharts + Element Plus（受控使用）；PM2
- 数据底座：TeslaMate PostgreSQL（`public` / `private` 只读）+ 自建 `app` schema + TeslaMate HTTP API
- 上游依据：[product-feature-plan.md](spec/product-feature-plan.md)、[teslamate-database-schema.md](spec/teslamate-database-schema.md)
- 视觉基线：[design/prototype](../design/prototype)（`src/base.css` 的设计令牌为唯一色彩/字号来源）

> 本文件是项目架构基线。修改分层、数据访问边界、命名规则、指标口径、门禁级别，必须提交 ADR 并经架构负责人评审。

---

## 0. 项目定位与术语

| 术语 | 含义 |
| --- | --- |
| TeslaMate 库 | 现有 PostgreSQL 实例 `teslamate`（22 张表），本项目对其 **只读** |
| `app` schema | 本项目自建 schema，承载衍生数据（标签、快照、告警、命令日志、聚合视图） |
| 数据底座 | TeslaMate 库 + TeslaMate HTTP API，二者构成唯一数据来源 |
| 指标口径 | 一个业务指标的唯一定义（公式、单位、精度、数据来源、边界条件），见附录 A |
| 降采样 | 轨迹/曲线在服务端或渲染端抽稀到目标点数，见 §5.7 |
| 能力边界 | 数据无法支撑、明确不做或只能降级展示的功能，见 §7.3 |

产品形态：响应式 Web（PC 左导航 + 移动端底部 5 Tab），页面为 总览 / 行程 / 充电 / 电池 / 统计 / 车辆 / 设置。

---

## 1. 架构原则

1. **模块化单体优先**：先保证模块边界清晰，不提前拆微服务。
2. **单向依赖**：上层可依赖下层，下层不得反向依赖上层。
3. **Controller 不碰数据库，Service 不碰 HTTP**：Controller 只处理请求/响应，Service 承载业务，Repository 封装数据访问。
4. **数据底座只读**：TeslaMate 的 `public`、`private` 一律只读；所有新增数据只进 `app` schema。
5. **请求入参必须 Zod 校验**：`body`、`query`、`params` 均不得裸用。
6. **错误统一**：业务错误抛 `AppError`，由全局错误中间件转换响应。
7. **配置集中**：禁止业务代码散落 `process.env`。
8. **跨模块通过公共出口**：只能引用 `modules/<domain>/index.ts` 暴露的契约。
9. **前端组件不直接发请求**：统一走 `api` 层与 Axios 实例。
10. **指标单一实现**：同一指标只允许一处公式实现（后端 `modules/metric`），前端只格式化、不重算。
11. **单位与坐标在边界收敛**：API 只出基础单位（km / kWh / kW / °C / m / bar / Wh/km / 元），坐标只出 WGS84。
12. **命名即规范**：文件、目录、类型、数据库、API、错误码全部按本文件执行。
13. **门禁可执行**：能自动检查的必须进 CI；不能自动检查的进 PR 清单。

---

## 2. 顶层分层与依赖方向

### 2.1 数据底座分层

```text
浏览器（Vue 3）
   │  HTTPS / JSON
apps/web  ── axios 实例 ──►  apps/api（Express 5）
                                │
                    modules（controller → service）
                                │
                          repositories
                    ┌───────────┼────────────────────┐
        infra/teslamate      infra/prisma       infra/teslamate-api
        （只读 SQL 适配）    （app schema 读写）  （TeslaMate HTTP，实时/命令）
                    │               │                    │
              TeslaMate public   app schema        TeslaMate HTTP API
```

### 2.2 后端分层

```text
routes -> controller -> service -> repository -> infra/teslamate | infra/prisma | infra/teslamate-api
                 \-> common/errors、common/http、common/utils
middleware/auth/validate/requestId/logger 为横切层
config 可被所有层读取；infra 不得依赖 modules；common 不得依赖 modules
```

| 层 | 职责 | 禁止 |
| --- | --- | --- |
| routes | 路由注册、中间件编排、权限码声明 | 写业务逻辑 |
| controller | 解析请求、调用 service、返回统一响应 | import Prisma / `pg` / 写 SQL |
| service | 业务规则、事务边界、跨 repository 编排、指标调用 | 依赖 `req/res/next` |
| repository | 查询封装、行 → 领域对象映射（含时区/单位归一） | 写业务判断、返回 Express 对象 |
| infra/teslamate | 只读连接池、SQL 执行守卫、TeslaMate 表访问原语 | 依赖 modules；执行非 SELECT |
| infra/prisma | `app` schema 的 Prisma client | 映射或迁移 TeslaMate 表 |
| infra/teslamate-api | TeslaMate HTTP 客户端（状态、命令） | 依赖 modules；缓存业务结果 |
| infra/cache | 缓存统一入口（MVP 进程内 LRU，P1 可换 Redis） | 业务层直连 Redis |
| common | 错误、响应、工具、通用类型 | 依赖业务模块 |
| config | 环境变量 Zod 校验与配置导出 | 散落读取 env |

### 2.3 前端分层

```text
views / modules 页面 -> modules 业务组件/composables/stores/api -> components 通用组件 -> utils/types
router 只做路由与守卫；api 只做请求；stores 只做状态
```

禁止：组件直接 `axios`；store 直接操作 DOM；通用组件依赖业务模块；跨模块深引用内部文件；页面内重算业务指标。

---

## 3. 推荐仓库目录

```text
.
├─ src/                              # 代码根（pnpm 工作区根）；仓库根不放业务代码
│  ├─ apps/
│  │  ├─ api/
│  │  │  ├─ prisma/
│  │  │  │  ├─ schema.prisma         # 仅映射 app schema
│  │  │  │  └─ migrations/
│  │  │  └─ src/
│  │  │     ├─ app.ts
│  │  │     ├─ server.ts
│  │  │     ├─ config/
│  │  │     ├─ middlewares/
│  │  │     ├─ routes/index.ts
│  │  │     ├─ modules/
│  │  │     │  └─ drive/
│  │  │     │     ├─ drive.routes.ts
│  │  │     │     ├─ drive.controller.ts
│  │  │     │     ├─ drive.service.ts
│  │  │     │     ├─ drive.repository.ts
│  │  │     │     ├─ drive.schema.ts
│  │  │     │     ├─ drive.mapper.ts
│  │  │     │     ├─ drive.types.ts
│  │  │     │     ├─ drive.errors.ts
│  │  │     │     └─ index.ts
│  │  │     ├─ common/
│  │  │     │  ├─ errors/
│  │  │     │  ├─ http/
│  │  │     │  ├─ utils/
│  │  │     │  └─ types/
│  │  │     └─ infra/
│  │  │        ├─ teslamate/         # 只读 SQL 适配 + 查询守卫
│  │  │        ├─ prisma/
│  │  │        ├─ teslamate-api/
│  │  │        ├─ cache/
│  │  │        └─ logger/
│  │  └─ web/
│  │     └─ src/
│  │        ├─ main.ts
│  │        ├─ App.vue
│  │        ├─ api/http.ts
│  │        ├─ router/
│  │        ├─ stores/
│  │        ├─ layouts/
│  │        ├─ components/           # 通用组件，禁止依赖业务模块
│  │        ├─ composables/
│  │        ├─ modules/
│  │        │  └─ drives/
│  │        │     ├─ api/drive.api.ts
│  │        │     ├─ components/
│  │        │     ├─ composables/
│  │        │     ├─ views/
│  │        │     ├─ stores/drive.store.ts
│  │        │     ├─ types/drive.types.ts
│  │        │     ├─ schemas/drive.schema.ts
│  │        │     ├─ drive.routes.ts
│  │        │     └─ index.ts
│  │        ├─ views/                # 仅登录、404 等全局页面
│  │        ├─ types/
│  │        ├─ utils/                # units.ts、time.ts、geo.ts 唯一换算入口
│  │        └─ styles/               # 设计令牌（来源：design/prototype/src/base.css）
│  ├─ packages/
│  │  ├─ shared/                     # 纯类型、错误码、指标注册表、通用常量，禁止业务实现
│  │  └─ config/                     # eslint / tsconfig / prettier / depcruise 共享配置
│  ├─ scripts/                       # 门禁检查脚本
│  ├─ pnpm-workspace.yaml
│  └─ package.json
├─ docs/
│  ├─ ARCHITECTURE_GOVERNANCE.md
│  ├─ adr/                           # 架构决策记录
│  └─ spec/                          # 产品方案、数据库结构说明等输入基线
├─ design/
│  └─ prototype/                     # 原型与设计规范（build.py / design-spec.html）
├─ .github/workflows/                # CI 必须在仓库根
└─ README.md
```

规则：本文中 `apps/…`、`packages/…`、`scripts/…`、`prisma/…` 路径均相对代码根 `src/`，所有 `pnpm` 命令默认在 `src/` 下执行；`modules/<domain>` 使用单数 kebab-case，每个模块必须有 `index.ts` 公共出口，模块外只能引用 `index.ts`。

### 3.1 模块清单（固定命名）

| 端 | 模块 | 覆盖页面/能力 |
| --- | --- | --- |
| api | `car` | 车辆主数据、状态概览 |
| api | `drive` | 行程列表（标签筛选/排序/分页）、详情、轨迹、曲线、标注（`app.drive_annotations`）、同路线历史、多行程对比（ADR-0009） |
| api | `charge` | 充电过程、充电明细曲线、充电分析（交直流占比 / 时段分布 / 充电站统计） |
| api | `charging-cost` | 费用覆盖 + 应用自有电价配置（`app.charging_geofences` / `app.tou_rates` / `app.charging_settings`，ADR-0008）与 TOU 计算 |
| api | `battery` | SOH 快照、容量估算、续航达成、充电习惯评分（ADR-0010） |
| api | `stats` | 日/周/月/年聚合、报表、趋势（日/周/月粒度）、温度区间能耗与油费等效（ADR-0010） |
| api | `location` | 地址、轨迹热力、常去地点、停留点聚类与围栏命名复用、地图配置（ADR-0011） |
| api | `metric` | 指标口径纯函数（无 IO） |
| api | `setting` | 单位/主题/数据质量 |
| api | `alert`（P2） | 告警规则与通知 |
| api | `command`（P2） | 远程命令与审计 |
| api | `maintenance`（P2） | 保养 / 保险 / 年检记录（ADR-0007） |
| api | `auth`（P2） | 单账号登录、会话令牌与状态（ADR-0012） |
| api | `channel`（P2） | TeslaMate API / Webhook 通道诊断与联调（ADR-0014） |
| api | `sync`（P2） | 物化快照刷新、`drive_tracks` / `sync_state` 诊断与手动刷新（ADR-0015） |
| web | `overview` | 总览 |
| web | `drives` | 行程列表 / 详情 |
| web | `charging` | 充电列表 / 详情 / 分析卡片 |
| web | `maps` | 示意底图 / 高德底图切换（按需加载，默认离线） |
| web | `battery` | 电池健康 |
| web | `stats` | 统计报表 |
| web | `vehicle` | 车辆与位置 |
| web | `settings` | 设置、数据质量、数据源 |

---

## 4. 命名规范

### 4.1 目录与文件

| 对象 | 规范 | 示例 |
| --- | --- | --- |
| 目录 | kebab-case，业务模块用单数 | `drive/`、`charging-cost/` |
| 后端文件 | kebab-case + 角色后缀 | `drive.controller.ts` |
| 前端组件 | PascalCase.vue | `DriveList.vue`、`SocRing.vue` |
| Composable | `useXxx.ts` | `useDriveTrack.ts` |
| Store | `xxx.store.ts` | `drive.store.ts` |
| API 文件 | `xxx.api.ts` | `drive.api.ts` |
| 路由文件 | `xxx.routes.ts` | `drive.routes.ts` |
| Schema | `xxx.schema.ts` | `drive.schema.ts` |
| 类型 | `xxx.types.ts` | `drive.types.ts` |
| 错误 | `xxx.errors.ts` | `drive.errors.ts` |
| 测试 | `*.spec.ts` / `*.test.ts` | `drive.service.spec.ts` |
| SQL 文件 | kebab-case + `.sql`，放 `infra/teslamate/queries/` | `daily-stats.sql` |
| 静态资源 | kebab-case | `empty-track.svg` |
| 环境文件 | `.env.example`、`.env.production` | 禁止提交 `.env` |

禁止中文、空格、无意义缩写、`misc`、`temp`、`new`、`final` 等目录名。

### 4.2 代码命名

| 对象 | 规范 | 示例 |
| --- | --- | --- |
| 变量/函数 | camelCase，函数动词开头 | `getDriveById`、`computeSoh` |
| 类型/接口/类 | PascalCase，接口不加 `I` | `DriveDetail`、`DriveTrackQuery` |
| 常量 | UPPER_SNAKE_CASE | `MAX_TRACK_POINTS` |
| 枚举 | 名 PascalCase，成员 UPPER_SNAKE_CASE | `DriveSort.DISTANCE_DESC` |
| 布尔 | `is/has/can/should` 开头 | `isCharging`、`hasSohSample` |
| Zod schema | camelCase + `Schema` | `driveListQuerySchema` |
| 类型推导 | `z.infer` | `type DriveListQuery = z.infer<typeof driveListQuerySchema>` |
| 错误码 | UPPER_SNAKE_CASE | `DRIVE_NOT_FOUND` |
| 权限码 | `resource:action` | `drive:read`、`command:unlock` |
| 指标 ID | `domain.metric`，注册于附录 A | `energy.consumption`、`battery.soh` |
| 缓存 key | `insight:{module}:{entity}:{carId}:{...}` | `insight:status:car:1` |
| API 路径 | kebab-case 复数 | `/api/v1/drives` |
| JSON 字段 | camelCase | `pageSize`、`batteryLevel` |
| 数据库表（app） | snake_case 复数 | `drive_tags`、`battery_snapshots` |
| 数据库列 | snake_case | `created_at` |
| Prisma Model | PascalCase 单数 + `@@map` / `@@schema("app")` | `DriveTag @@map("drive_tags")` |
| 物化视图 | `mv_` 前缀 | `mv_daily_stats` |
| 环境变量 | UPPER_SNAKE_CASE | `TESLAMATE_DSN` |
| 事件名 | `domain:action` | `drive:finished` |

统一使用命名导出，禁止无必要 `default export`；禁止裸 `any`、无说明 `@ts-ignore`。

---

## 5. 后端代码规范

### 5.1 请求处理链路

```text
requestId -> logger -> cors/helmet -> json -> auth -> validate(Zod) -> controller -> service -> repository -> 数据源
-> notFound -> errorHandler
```

Express 5 可自动转发 async 异常，但仍必须注册统一 `errorHandler`。Controller 不写 `try/catch` 业务分支，只调用 service。

### 5.2 统一响应

成功：

```json
{ "code": 0, "message": "ok", "data": {}, "requestId": "..." }
```

失败：

```json
{ "code": "DRIVE_NOT_FOUND", "message": "行程不存在", "details": {}, "requestId": "..." }
```

HTTP 状态：400 参数校验失败；401 未认证；403 无权限；404 不存在；409 冲突；422 语义不合法（如时间范围过大）；500 系统错误；502 上游不可用（TeslaMate API）。

业务错误统一抛 `AppError(code, message, httpStatus, details)`。

约定错误码（新增须登记）：

| 错误码 | 场景 |
| --- | --- |
| `CAR_NOT_FOUND` / `DRIVE_NOT_FOUND` / `CHARGE_NOT_FOUND` | 资源不存在 |
| `INVALID_RANGE` | `from > to` 或缺失时间范围 |
| `RANGE_TOO_LARGE` | 时间范围超出模块上限（如 `positions` 明细 > 7 天） |
| `DATA_NOT_READY` | 数据量不足（SOH 样本 < 5） |
| `RATE_NOT_CONFIGURED` | 未配置 `geofences` / `tou_rates`，费用不可算 |
| `UPSTREAM_UNAVAILABLE` | TeslaMate HTTP API 不可达或超时 |
| `REMOTE_COMMAND_DISABLED` | 远程命令能力未开启 |

**数据不足不是错误**：返回 200，`data` 内给出 `{ items: [], empty: true, reason: "DATA_NOT_READY", required: 5, actual: 2 }`，前端渲染空态。

### 5.3 入参校验

所有 `body/query/params` 必须经 Zod middleware 校验，结果写入 `req.validated`，Controller 只读取校验后数据。禁止在 Controller 中手写 `req.body.xxx` 类型断言。

列表接口统一分页：`page`（默认 1）、`pageSize`（默认 20，上限 `MAX_PAGE_SIZE = 100`）、`sort=field:asc|desc`、时间范围 `from`/`to`（ISO 8601 带时区）。越界由 schema 直接拒绝。

### 5.4 数据访问规范（本项目核心）

#### 5.4.1 访问边界

| 数据库对象 | 访问方式 | 权限 | 迁移 |
| --- | --- | --- | --- |
| `app.*` | `infra/prisma` | 读写 | Prisma migrate（我们维护） |
| `public.*`（TeslaMate） | `infra/teslamate` 只读 SQL | 仅 SELECT | **禁止**任何 DDL/DML |
| `private.tokens` | 禁止访问 | 无 | 禁止 |

- TeslaMate 使用独立只读角色连接（`TESLAMATE_DSN`），连接串必须带 `options=-c default_transaction_read_only=on`。
- `prisma/schema.prisma` 只允许出现 `@@schema("app")` 的模型；出现 TeslaMate 表模型即为红线。
- 禁止在 `app` schema 中建立指向 `public` 表的外键约束（避免 TeslaMate 升级/回填时锁表与级联风险）；关联只在查询层做。

#### 5.4.2 查询守卫（强制）

`infra/teslamate` 统一出口 `readOnlyQuery<T>(sql, params, scope)`，执行前校验：

1. SQL 必须以 `SELECT` 或 `WITH` 开头，且不含 `INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|GRANT|CREATE`（关键字检测按词边界）。
2. 必须使用参数化（`$1..$n`），禁止模板字符串拼接值。
3. 必须声明 `scope`：`{ carId, from?, to?, driveId?, chargingProcessId?, chargingProcessIds? }`；`positions`、`charges`、`states` 的查询缺失 `carId` 或时间窗/主键范围时直接抛错。
4. 单条语句 `statement_timeout`：交互接口 3s，聚合/报表 10s。
5. 返回行数上限 5000（超出必须走聚合或降采样）。

#### 5.4.3 SQL 规范

- 禁止 `SELECT *`（仓库层显式列名，便于列级契约稳定）。
- 大表（`positions` 24 万行且持续增长）必须命中索引：`(car_id, date)` 复合索引或 BRIN；`EXPLAIN` 出现全表 Seq Scan 的查询不得合入。
- 时间列是 `timestamp without time zone`（TeslaMate 约定为 UTC）：SQL 中必须显式 `date AT TIME ZONE 'UTC' AS date_utc`，聚合切日必须 `date_trunc('day', date AT TIME ZONE 'Asia/Shanghai')`。
- 充电与行程无外键（按时间区间弱关联），Repository 必须使用半开区间 `[start_date, end_date)`，并在注释中写明关联假设。
- `charging_processes.end_date IS NULL` 表示进行中，所有统计必须显式处理该实时态。
- 允许并推荐：`app.mv_daily_stats`、`app.mv_hourly_stats`、`app.drive_tracks` 等预聚合对象；其刷新策略在 §5.8。

#### 5.4.4 Prisma 规范（app schema）

- 只通过 `infra/prisma` 暴露 client；Repository 封装查询。
- 事务边界在 Service，使用 `prisma.$transaction`；Repository 可接收可选 tx client。
- 迁移只能通过 `prisma migrate dev/deploy` 生成，禁止手改已提交迁移。
- `app` 表统一 `snake_case` 复数，Model PascalCase 单数，字段 camelCase + `@map`。
- 审计字段统一 `createdAt` / `updatedAt`（`timestamptz`），软删除统一 `deletedAt`。
- 破坏性变更（删列/改类型/删表）必须双人 Review 并附数据迁移脚本。

### 5.5 时区、单位与坐标

| 主题 | 规则 |
| --- | --- |
| 存储 | TeslaMate 列为 UTC；`app` 表统一 `timestamptz` |
| 输出 | API 一律 ISO 8601 带 `Z`；聚合接口在响应中声明 `timezone: "Asia/Shanghai"` |
| 展示 | 前端 `dayjs` + `timezone` 插件统一转 `Asia/Shanghai`；禁止 `new Date('2026-12-30 10:00:00')` 这类无时区解析 |
| 切日 | 日/周/月聚合按 `Asia/Shanghai` 切分，跨日边界必须与 TeslaMate Grafana 口径一致（误差 < 3%） |
| 单位 | API 只出基础单位：`km`、`km/h`、`kWh`、`kW`、`°C`、`m`、`bar`、`%`、`Wh/km`、`元`；换算只在前端 `utils/units.ts` |
| 金额 | DB `numeric(10,4)`，API 输出 2 位小数，展示四舍五入，禁止浮点累加后直接展示 |
| 坐标 | DB 为 WGS84；GCJ-02 转换仅在渲染/导航层（前端 `utils/geo.ts` 或库内 `wgs84_to_gcj02_lat/lng`），**禁止把 GCJ-02 写回数据库或缓存** |

### 5.6 指标口径

- 所有业务指标实现集中在 `apps/api/src/modules/metric/`，为纯函数、无 IO、可单测。
- 每个指标必须在 `packages/shared/src/metrics/registry.ts` 注册 `id / 名称 / 单位 / 精度 / 公式 / 数据来源 / 边界条件`，并与附录 A 一致。
- 接口返回指标时携带 `metricId`，前端仅按注册表格式化（精度、单位、正负号）。
- 前端禁止重算业务指标；地图/图表的插值与降采样不属于重算，但必须在组件注释中标注数据来源接口。
- 修改任一指标公式 = 口径变更：必须更新附录 A 与 registry，同步发 ADR，并在 PR 说明对历史报表的影响。

### 5.7 降采样规则

| 场景 | 策略 | 上限 |
| --- | --- | --- |
| 行程轨迹（服务端） | 距离阈值 50 m 或时间阈值 10 s 保留一点 | `MAX_TRACK_POINTS = 800` |
| 地图缩放（前端） | Douglas-Peucker | 按缩放级别 |
| 曲线图（前端/服务端） | LTTB | 容器像素宽 × 1.5，上限 1200 |
| 全量热力图 | 服务端网格聚合（如 200 m 网格） | 单请求 ≤ 2000 网格 |

`app.drive_tracks` 存降采样轨迹（JSONB，附带 `point_count`、`algorithm_version`），算法或参数变更必须升 `algorithm_version` 并支持重算。

### 5.8 缓存与实时策略

- 缓存必须经 `infra/cache`，key 按 §4.2 规范，禁止业务层直连 Redis。
- TTL：

| 数据 | TTL | 主动失效 |
| --- | --- | --- |
| 车辆实时状态 | 30 s | 命令执行后 |
| 今日概览 | 60 s | 行程/充电结束时 |
| 行程/充电列表 | 120 s | 新行程入库 |
| 行程详情与曲线（历史不可变） | 30 min | 手工刷新 |
| 聚合统计（物化视图） | 5 min | 视图刷新后 |
| 周报/月报 | 30 min | 手工刷新 |
| 设置、地址字典 | 10 min | 写入后 |

- 实时层只走 TeslaMate HTTP API，历史统计只查库，禁止用 `positions` 轮询模拟实时。
- 前端轮询：车况 30 s、充电中 60 s、页面隐藏即停止。

### 5.9 鉴权与权限

- `auth` 中间件解析 token，写入 `req.auth`。
- 权限判断使用 `requirePermission('drive:read')` 中间件；数据范围在 Service 处理。
- 单用户场景也必须保留权限码声明，便于后续多用户扩展；前端 `meta.permissions` 与后端权限码一致，前端权限只做展示控制，后端必须校验。

### 5.10 远程命令（P2，默认关闭）

- 命令白名单枚举：`lock`、`unlock`、`climate_on`、`climate_off`、`set_charge_limit`、`start_charging`、`stop_charging`、`flash`、`honk`。
- 能力受 `FEATURE_REMOTE_COMMAND` 开关控制，关闭时接口返回 `REMOTE_COMMAND_DISABLED`，前端隐藏入口。
- 每次命令必须：二次确认（前端）→ 幂等键（后端 30 s 去重）→ 30 s 超时 → 写 `app.command_logs`（`requestId`、命令、参数、结果、耗时、来源 IP）。
- 危险命令（`unlock`、`flash`、`honk`）独立权限码，且必须校验车辆当前状态（如 `unlock` 前记录 `isLocked`）。

---

## 6. 前端代码规范

- 页面放 `modules/<domain>/views`；全局 `views` 仅登录、404 等。
- 通用组件放 `components`，不得依赖业务模块。
- 请求统一走 `src/api/http.ts` 实例，API 文件导出函数，如 `getDriveList(params)`；响应解包与错误码映射在 `http.ts` 统一处理。
- Pinia store 命名 `useXxxStore`，只存状态与动作，不直接发裸请求。
- 路由懒加载，`name` 唯一，`meta` 声明 `title/permissions/roles`；移动端与 PC 端路由共用，布局差异由 `layouts` 与断点控制。
- 视觉必须使用设计令牌（`styles/tokens.css`，取值来源 `design/prototype/src/base.css`：`--bg #060607`、`--surface #111113`、`--accent #E82127`、`--blue #5B9DFF`、`--green #2ED3A0`、`--amber #F3B04A`、`--font Manrope/Noto Sans SC`）。禁止硬编码色值与字号。
- Element Plus 仅限表单控件、日期选择、弹层等基础交互，必须经 `components/base` 二次封装并套用令牌；不得直接使用未封装的 EP 组件造成视觉漂移。
- 图表统一用 `components/charts` 封装的 ECharts 组件（主题、tooltip、空态、降采样入口集中管理），禁止页面内直接 `echarts.init`。
- 地图统一用 `components/map` 封装（底图、坐标转换、轨迹着色），页面不得直接操作地图实例 SDK。
- 空态与降级必须实现：数据不足、未配置电价、能力未开启、上游不可用四种状态各有标准组件。
- 表单校验 schema 与后端字段命名一致；单位换算只走 `utils/units.ts`；时间只走 `utils/time.ts`。
- 禁止组件直接 `axios`、禁止跨模块深引用、禁止在模板写复杂业务逻辑。
- 性能：首屏 JS（gzip）≤ 300 KB；路由级代码分割；行程详情页 LCP < 2.5 s（弱网 4G 模拟）。

---

## 7. 功能规范约束

### 7.1 功能准入条件

新增功能必须同时满足，缺一不得进入开发：

1. 在 §3.1 有归属模块，且数据来源在数据资产盘点中有明确表/字段或 API。
2. 指标已登记附录 A（公式、单位、精度、边界）。
3. 定义空态与降级行为（数据不足 / 未配置 / 能力关闭 / 上游失败）。
4. 明确性能预算（接口 P95、首屏耗时、单次返回点数）。
5. 涉及写操作时，定义审计、幂等与二次确认。

### 7.2 功能—数据矩阵（节选，新增功能必须补行）

| 功能 | 数据来源 | 降级/边界 |
| --- | --- | --- |
| 车况卡 | TeslaMate API `/status` + 最新 `positions` | 上游失败 → 展示最后已知状态 + "数据延迟"标记 |
| 今日概览 | `drives` + `charging_processes` 聚合 | 无数据 → 零值卡，不显示百分比 |
| 行程列表/详情 | `drives` + `positions` | 轨迹缺失 → 隐藏地图区，指标保留 |
| 轨迹回放 | `positions`（降采样 ≤ 800 点） | 点数不足 2 → 禁用播放 |
| 能量流拆解 | `positions.power` / `is_climate_on` / `battery_heater_on` | 字段为空 → 该分项显示"—"，不补零 |
| 充电曲线 | `charges` | 明细与过程不一致时以 `charging_processes` 聚合值为准并标注 |
| 费用/分时电价 | `geofences`、`tou_rates`、`charging_processes_tou_cost`、费用覆盖表 | 未配置 → 显示"未配置电价"，禁止默认 0 元 |
| SOH 趋势 | `app.battery_snapshots`（SOC ≥ 95% 样本） | 样本 < 5 → 仅显示单点 + 采集说明 |
| 续航达成率 | `drives` 起止续航 | 续航字段缺失 → 该行程不计入分母 |
| 驾驶行为评分 | `positions` 相邻点 `dv/dt` | 采样间隔 > 10 s 的片段剔除，避免误判 |
| 常去地点/围栏 | `positions` + `geofences` | 未配置围栏 → 仅展示聚类建议 |
| 胎压 | `positions.tpms_*` | **不可做**：97% 缺失，禁止上线该模块 |
| 哨兵/安防 | 无 | **不可做**：TeslaMate 不采集，禁止承诺 |
| 远程控制 | TeslaMate 命令 API | 未授权/开关关闭 → 入口隐藏，只读 |

### 7.3 能力边界（硬约束）

1. 胎压监测、哨兵事件、保养工单、保险年检不得以"实时可用"描述，只能作为 P1/P2 手工录入或隐藏。
2. SOH 只能"样本反推"，不得宣称 BMS 精度；无样本时不得渲染伪造趋势线。
3. 费用类指标在电价未配置时不得展示金额，只展示电量。
4. 历史断档（2026-12-17 之前）不得用插值填充，报表必须标注数据起点。
5. 实时数据只来自 TeslaMate API，禁止以 `positions` 最新点冒充"当前状态"并省略时间戳。

### 7.4 数据质量约束

- 数据质量页（设置模块）必须展示：各表行数、关键字段缺失率、数据起点、`charges` 与 `charging_processes` 一致性告警。
- 任一功能在关键字段缺失率超过阈值时有降级策略：

| 字段 | 实测缺失率 | 阈值 | 行为 |
| --- | --- | --- | --- |
| `positions.rated_battery_range_km` | 97.1% | > 50% | 隐藏续航类卡片，仅用 `battery_level` |
| `positions.tpms_*` | 97.1% | > 10% | 整模块隐藏 |
| `positions.elevation` | 3% | > 20% | 隐藏爬升/下降，标注推算 |
| `charging_processes.cost` | 依赖电价配置 | 未配置 | 显示"未配置"，不显示 0 |

---

## 8. 门禁分级与检查项

### 8.1 P0 阻断合并门禁

| 编号 | 门禁 | 检查方式 |
| --- | --- | --- |
| G01 | TypeScript 严格模式通过 | `tsc --noEmit` |
| G02 | ESLint 通过，无 error | `eslint .` |
| G03 | Prettier 格式通过 | `prettier --check` |
| G04 | 分层依赖与循环依赖通过 | `dependency-cruiser` |
| G05 | Prisma schema 校验通过，且仅含 `app` schema 模型 | `prisma validate` + `scripts/check-schema.mjs` |
| G06 | 前后端构建通过 | `pnpm build` |
| G07 | 单测/集成测试通过 | `pnpm test`（数据访问层用固定快照库 fixture） |
| G08 | 禁止密钥入库 | secret scan |
| G09 | 文件命名检查通过 | `scripts/check-names.mjs` |
| G10 | Commit 信息符合 Conventional Commits | commitlint |
| G11 | SQL 只读与范围守卫通过 | `scripts/check-sql.mjs`（关键字、参数化、`carId`/时间窗、`SELECT *`） |
| G12 | 指标口径登记一致 | `scripts/check-metrics.mjs`（registry ↔ 附录 A ↔ 接口 `metricId`） |
| G13 | 时区/单位/坐标边界检查 | ESLint 自定义规则（禁止无时区 `new Date`、禁止业务层单位换算、禁止 GCJ-02 落库） |
| G14 | 接口契约与前端类型同步 | Zod schema 导出类型 + `openapi --check`（允许同源类型复用方式） |

### 8.2 P1 警告门禁

| 项 | 阈值/要求 |
| --- | --- |
| 覆盖率 | 全局 ≥ 70%，`modules/metric` ≥ 90% |
| 函数复杂度 | 圈复杂度 ≤ 15 |
| 重复代码 | < 3% |
| `console.log` | 生产代码 0 处（用 `infra/logger`） |
| TODO | 必须带负责人与 issue 号 |
| 新增依赖 | PR 说明用途、License、体积、安全影响 |
| 大表查询 | PR 附 `EXPLAIN` 结果，禁止 Seq Scan |
| 接口性能 | 列表 P95 ≤ 300 ms，详情 ≤ 800 ms，报表 ≤ 2 s（本地快照库基准） |
| 前端体积 | 首屏 JS（gzip）≤ 300 KB，单路由 chunk ≤ 150 KB |
| 页面性能 | 行程详情 LCP < 2.5 s（4G 模拟） |

### 8.3 人工门禁

以下变更必须架构负责人 Review，并补充 ADR 或设计说明：

1. 新增跨模块契约或新增模块。
2. `app` schema 的破坏性迁移（删列/改类型/删表/加唯一约束）。
3. 新增基础设施依赖（Redis、消息队列、对象存储、第三方地图/推送）。
4. 修改指标口径、降采样策略、缓存 TTL。
5. 修改权限模型或开启远程命令能力。
6. 引入新的图表/地图/状态管理/请求库。
7. 变更数据底座访问边界（任何触碰 `public`/`private` 写操作的需求一律拒绝并转 ADR）。

---

## 9. 架构红线

以下任一出现即阻断合并：

1. Controller 直接 import Prisma / `pg` 或写 SQL。
2. Service 依赖 `req/res/next`。
3. Repository 写业务规则（如评分、SOH 判断）。
4. 跨模块深引用 `modules/other/xxx.repository.ts`。
5. 前端组件直接 `axios`。
6. 请求参数未经 Zod 校验。
7. 裸 `any`、无说明 `@ts-ignore`。
8. 硬编码密钥、Token、生产 URL、数据库连接串。
9. 对 TeslaMate `public`/`private` 执行任何 DML/DDL，或把 TeslaMate 表映射进 Prisma。
10. 手改已提交 migration；提交 `.env`、密钥、构建产物。
11. 出现循环依赖。
12. 生产代码使用 `console.log` 代替 logger。
13. 前端重算业务指标、API 返回非基础单位、GCJ-02 坐标落库。
14. 对 `positions`/`charges` 的无 `carId` + 时间窗/主键范围的全表查询，或单次返回超过 5000 行原始采样。
15. 电价未配置时展示 0 元或伪造费用数据。

---

## 10. 自动化门禁示例

`package.json` 脚本建议：

```json
{
  "scripts": {
    "lint": "eslint .",
    "typecheck": "pnpm -r typecheck",
    "arch:check": "depcruise apps packages --config .dependency-cruiser.cjs",
    "prisma:validate": "prisma validate --schema apps/api/prisma/schema.prisma",
    "check:schema": "node scripts/check-schema.mjs",
    "check:sql": "node scripts/check-sql.mjs",
    "check:names": "node scripts/check-names.mjs",
    "check:metrics": "node scripts/check-metrics.mjs",
    "test": "pnpm -r test",
    "build": "pnpm -r build",
    "gate": "pnpm lint && pnpm typecheck && pnpm arch:check && pnpm prisma:validate && pnpm check:schema && pnpm check:sql && pnpm check:names && pnpm check:metrics && pnpm test && pnpm build"
  }
}
```

`dependency-cruiser` 必配规则：

| 规则 | 内容 |
| --- | --- |
| `no-circular` | 禁止循环依赖 |
| `api-controller-no-data-access` | `*.controller.ts` 不得依赖 `infra/*`、`*.repository.ts` |
| `api-service-no-express` | `modules/**/*.service.ts` 不得依赖 `express`、`req/res/next` 相关类型 |
| `api-repository-no-business` | `*.repository.ts` 不得依赖 `*.service.ts`、`*.controller.ts` |
| `api-only-infra-teslamate` | `modules/**` 不得直接依赖 `pg`，只能经 `infra/teslamate` |
| `common-no-modules` | `common/**` 不得依赖 `modules/**` |
| `infra-no-modules` | `infra/**` 不得依赖 `modules/**` |
| `cross-module-only-index` | 跨模块只能引用 `modules/<x>/index.ts` |
| `web-components-no-axios` | `components/**`、`modules/**/components/**` 不得依赖 `axios` |
| `web-no-cross-module-internal` | `modules/a/**` 不得引用 `modules/b/` 内部文件（除 `index.ts`） |
| `shared-pure` | `packages/shared` 不得依赖 express / vue / prisma / pg |

CI 最小流程（工作目录为 `src/`）：

```yaml
defaults:
  run:
    working-directory: src
steps:
  - pnpm install --frozen-lockfile
  - pnpm lint
  - pnpm typecheck
  - pnpm arch:check
  - pnpm prisma:validate
  - pnpm check:schema
  - pnpm check:sql
  - pnpm check:names
  - pnpm check:metrics
  - pnpm test
  - pnpm build
  - secret-scan
```

数据相关门禁的实现要点：

- `check-schema.mjs`：解析 `schema.prisma`，出现非 `app` schema 的 model/schema 即失败。
- `check-sql.mjs`：扫描 `infra/teslamate/**` 中 SQL 常量，校验首关键字、禁用关键字、参数化占位、`scope` 声明与 `SELECT *`。
- `check-metrics.mjs`：解析 `packages/shared/src/metrics/registry.ts` 与本文附录 A，做集合一致性比对；再扫描 API 响应中的 `metricId` 字面量。

---

## 11. PR 检查清单

- [ ] 变更属于明确模块，未跨层调用
- [ ] 新接口有 Zod schema、错误码、权限码、分页与时间范围校验
- [ ] Controller 无 Prisma/pg，Service 无 `req/res`
- [ ] 跨模块仅引用 `index.ts`
- [ ] 数据访问只在 `infra/teslamate`（只读）或 `infra/prisma`（app schema）
- [ ] 大表查询带 `carId` + 时间窗，附 `EXPLAIN`，无 Seq Scan
- [ ] 前端请求走 `api` 层，组件无直接 Axios，图表/地图走封装组件
- [ ] 指标使用 `metricId` 并已登记附录 A，未在前端重算
- [ ] 时间按 UTC 输出、`Asia/Shanghai` 展示；金额与单位按基础单位输出
- [ ] 坐标仅 WGS84 落库，GCJ-02 只在渲染层
- [ ] 数据库变更含 migration，未手改历史迁移，未触碰 `public`/`private`
- [ ] 命名符合规范，无中文/空格/临时文件
- [ ] 无裸 `any`、无密钥、无生产 `console.log`
- [ ] 新增功能附空态与降级说明（数据不足/未配置/能力关闭/上游失败）
- [ ] 关键逻辑有测试或说明
- [ ] 新增依赖已说明用途、License、体积与安全影响

---

## 12. 豁免流程

确需突破门禁时，在 PR 中增加 `ARCHITECTURE_EXCEPTION` 段落，说明：违反规则、原因、影响范围、替代方案、清理期限、负责人。

- 仅架构负责人可批准。
- P0 红线默认不豁免；数据底座红线（第 9 节 9、10 条）与指标口径红线（第 13 条）**一律不豁免**。
- 数据库破坏性变更必须双人 Review。

---

## 13. 落地顺序

1. 在代码根 `src/` 下建立 monorepo：`package.json`、`pnpm-workspace.yaml`、`apps/api`、`apps/web`、`packages/shared`、`packages/config`、`scripts`。
2. 配置 TypeScript strict、ESLint（含 G13 自定义规则）、Prettier、dependency-cruiser、commitlint。
3. 建立 `common/errors`、`common/http`、`infra/logger`、`infra/cache`。
4. 建立 `infra/teslamate`（只读角色 + `readOnlyQuery` 守卫 + 首条 `drives` 查询）、`infra/prisma`（`app` schema 空基线 + 首个迁移）。
5. 以 `drive` 模块为标准模板（routes → controller → service → repository → schema → index），复制到 `charge`、`battery`、`stats`。
6. 建立 `modules/metric` 与 registry，落地附录 A 前 6 个指标并补单测。
7. 前端落地设计令牌、`components/base`、`components/charts`、`components/map` 与 `api/http.ts`。
8. 接入 CI 门禁（仓库根 `.github/workflows/`）、PR 模板、ADR 模板。
9. 每个阶段新增业务必须按模块模板提交；架构评审只看边界与契约。

---

## 附录 A：指标口径台账

> 与 `packages/shared/src/metrics/registry.ts` 必须完全一致（G12 校验）。

| 指标 ID | 名称 | 公式 | 数据来源 | 单位/精度 | 归属 | 边界条件 |
| --- | --- | --- | --- | --- | --- | --- |
| `energy.consumption` | 百公里能耗 | `ΣΔkWh / Σkm × 100` | `drives`（优先 `usable_battery_level` 差值） | `Wh/km`，1 位 | `stats` | 距离 < 0.1 km 不计入 |
| `energy.trip_kwh` | 行程耗电 | `(startUsable% − endUsable%) × usableKwh / 100` | `drives` + `car_settings.usable_kwh_new` | `kWh`，2 位 | `drive` | 容量未配置时用 `rated_range` 反推并标记 |
| `energy.display` | 表显能耗 | `Σ(power × Δt) / distance` | `positions` | `Wh/km`，1 位 | `drive` | 相邻点间隔 > 60 s 剔除 |
| `energy.regen_ratio` | 能量回收占比 | `Σ\|power<0 积分\| / Σ\|总耗电\|` | `positions` | `%`，1 位 | `drive` | `power` 全空时返回 `DATA_NOT_READY` |
| `energy.climate_share` | 空调耗电占比 | `空调开启区间积分 / 总耗电` | `positions` | `%`，1 位 | `drive` | `is_climate_on` 为空不计入 |
| `charging.loss_rate` | 充电损耗率 | `(used − added) / used × 100` | `charging_processes` | `%`，1 位 | `charge` | `used` 为空返回 `null` |
| `charging.avg_power` | 平均充电功率 | `charge_energy_added / (duration_min/60)` | `charging_processes` | `kW`，1 位 | `charge` | 进行中行程用当前时长并标记 |
| `charging.peak_power` | 峰值充电功率 | `max(charger_power)` | `charges` | `kW`，整数 | `charge` | — |
| `charging.tou_cost` | 分时充电费用 | 读 `charging_processes_tou_cost.cost_tou`；覆盖表优先 | TOU 扩展表 + 覆盖表 | `元`，2 位 | `charging-cost` | 未配置电价 → `RATE_NOT_CONFIGURED`，禁止 0 |
| `battery.soh` | 电池健康度 | `rated_range@SOC≥95% / 标称续航 × 100` | `app.battery_snapshots` | `%`，1 位 | `battery` | 样本 < 5 → 单点；标称值取 `usable_kwh_new` 反推 |
| `battery.range_achievement` | 续航达成率 | `Σ实际里程 / Σ表显续航下降` | `drives` | 比值，2 位 | `battery` | 分母 ≤ 0 的行程剔除 |
| `battery.capacity_est` | 可用容量估算 | `ΔkWh / ΔSOC × 100` | `charging_processes` | `kWh`，1 位 | `battery` | 仅取 ΔSOC ≥ 30% 的样本 |
| `driving.score` | 驾驶评分 | `100 − (急加速×2 + 急刹×3 + 超速占比×50 + 怠速占比×20)`，下限 0 | `positions` | 分，整数 | `drive` | 权重与阈值进 registry，可配置 |
| `driving.hard_accel` | 急加速次数 | `dv/dt > 0.3g` 片段数 | `positions` | 次 | `drive` | 相邻间隔 > 10 s 剔除 |
| `driving.hard_brake` | 急刹次数 | `dv/dt < −0.35g` 片段数 | `positions` | 次 | `drive` | 同上 |
| `driving.overspeed_ratio` | 超速时长占比 | `超速时长 / 行驶时长` | `positions` | `%`，1 位 | `drive` | 阈值默认 120 km/h |
| `cost.per_km` | 每公里成本 | `Σ费用 / Σ里程` | `charging_processes`（费用口径同 `charging.tou_cost`） | `元/km`，2 位 | `stats` | 家充/公充分开统计 |
| `cost.fuel_equivalent` | 油费等效 | `里程/100 × 7.5 L/100km × 7.8 元/L`（节省 = 等效油费 − 实际电费） | `drives` + 费用口径（同 `charging.tou_cost`）+ 配置参数 | `元`，2 位 | `stats` | 实际电费未配置时节省为 `null`；油耗/油价参数进 registry，可配 |
| `charging.habit_score` | 充电习惯评分 | `100 − 低电量(<20%)充电占比×40 − 直流快充占比×20`，下限 0 | `charging_processes` + `charges` | `分`，整数 | `battery` | 无已完成充电 → `null`；权重进 registry，可配置 |
| `carbon.saved` | 碳减排 | `里程 × 0.192 kg CO₂/km` | `drives` + 配置参数 | `kg`，1 位 | `stats` | 参数进 registry，可配 |
| `state.online_rate` | 在线率 | `Σonline 时长 / 总时长` | `states` | `%`，1 位 | `stats` | 进行中状态按当前时间截断 |
| `state.idle_hours` | 停放时长 | `Σoffline 时长` | `states` | `h`，1 位 | `stats` | 无 `asleep` 时以 `offline` 近似并在文案标注 |

阈值常量集中定义（`packages/shared/src/metrics/thresholds.ts`）：`HARD_ACCEL_G = 0.3`、`HARD_BRAKE_G = 0.35`、`OVERSPEED_KMH = 120`、`SOH_MIN_SOC = 95`、`SOH_MIN_SAMPLES = 5`、`CARBON_KG_PER_KM = 0.192`、`MIN_TRIP_KM = 0.1`、`CHARGING_HABIT_SCORE_WEIGHTS = { lowSocRatio: 40, dcRatio: 20 }`、`HABIT_LOW_SOC_PCT = 20`、`FUEL_CONSUMPTION_L_PER_100KM = 7.5`、`FUEL_PRICE_YUAN_PER_L = 7.8`。

---

## 附录 B：`app` schema 规划

| 对象 | 用途 | 关键字段 | 阶段 |
| --- | --- | --- | --- |
| `app.drive_tags` | 行程标签 | `drive_id`、`tag`、`note`、`created_at` | P1 |
| `app.drive_tracks` | 降采样轨迹 | `drive_id`、`points jsonb`、`point_count`、`algorithm_version` | P1 |
| `app.battery_snapshots` | SOH 采样 | `car_id`、`captured_at`、`soc`、`rated_range_km`、`capacity_est`、`charging_process_id`、`source` | P1 |
| `app.alert_rules` | 告警规则 | `code`、`enabled`、`threshold jsonb`、`channels` | P2 |
| `app.alerts` | 告警记录 | `rule_code`、`car_id`、`triggered_at`、`payload`、`acknowledged_at` | P2 |
| `app.maintenance_records` | 保养记录 | `car_id`、`type`、`odometer`、`performed_at`、`cost`、`note` | P2 |
| `app.command_logs` | 命令审计 | `request_id`、`command`、`params jsonb`、`result`、`duration_ms`、`actor` | P2 |
| `app.sync_state` | 任务游标 | `job`、`last_cursor`、`updated_at` | P1 |
| `app.mv_daily_stats` | 日聚合视图 | `car_id`、`day`、`trips`、`km`、`minutes`、`kwh`、`cost` | P1 |
| `app.mv_hourly_stats` | 小时聚合视图 | `car_id`、`hour`、`km`、`kwh` | P1 |
| `app.car_profiles` | 车辆标称参数（标称额定续航 / 新车可用容量，补 TeslaMate 只读表空值） | `car_id`、`nominal_rated_range_km`、`usable_kwh_new`、`note`、`created_at/updated_at` | P1（阶段二，ADR-0005） |

约束：

1. 所有 `app` 表使用 `timestamptz`，审计字段 `created_at` / `updated_at`。
2. `drive_id`、`charging_process_id`、`car_id` 是来自 TeslaMate 的逻辑关联，**不加外键**，删除由任务清理。
3. 物化视图刷新由定时任务触发（日聚合每日 02:00、小时聚合每小时 05 分），刷新后失效对应缓存。
4. 任何新增 `app` 表必须同步更新本附录与 Prisma schema，并说明数据保留期与清理策略。

---

## 附录 C：ADR 模板

```markdown
# ADR-000X 标题

- 状态：提议 / 已接受 / 已废弃
- 日期：YYYY-MM-DD
- 决策者：

## 背景
## 决策
## 备选方案与放弃原因
## 影响（架构 / 数据 / 性能 / 运维 / 安全）
## 落地与回滚
```

需要 ADR 的场景见 §8.3。

---

## 附录 D：分期与门禁生效范围

| 阶段 | 交付 | 门禁范围 |
| --- | --- | --- |
| 阶段一（MVP） | 总览、行程、充电、设置 | G01–G11 全量生效；G12 对已上线指标生效；远程命令不实现 |
| 阶段二（分析深化） | 电池、统计、驾驶行为、地图 | 增加 G12 全指标、G14 契约校验；性能预算纳入 P1 阻断项 |
| 阶段三（实时与移动） | 实时状态、告警、PWA/App | 增加命令审计、推送通道、端到端冒烟测试 |

---

_本文件为项目架构基线；修改架构分层、数据访问边界、命名规则、指标口径、门禁级别必须提交 ADR 并通过架构负责人评审。_
