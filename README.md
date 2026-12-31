# Tesla Insight

> 个人自用的 Tesla 车辆数据分析平台：将 TeslaMate 采集的定位、行程、充电与状态数据，转化为可读的行程轨迹、能耗曲线、充电报告、电池健康趋势与统计年报。

<p>
  <img alt="Vue" src="https://img.shields.io/badge/Vue-3.5-42b883?style=flat-square&logo=vue.js&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Express" src="https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white" />
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-TeslaMate%20read--only-4169e1?style=flat-square&logo=postgresql&logoColor=white" />
  <img alt="Demo data" src="https://img.shields.io/badge/data-demo%20only-6b7280?style=flat-square" />
</p>

> **隐私说明**：本仓库不包含任何真实凭据、服务器地址、个人账号或真实车辆数据。README 与 `docs/screenshots/` 中的截图均由内置 Mock API（`src/scripts/e2e/mock-api.mjs`）生成，地点、VIN、坐标等均为虚构演示数据。

---

## 界面预览

### 桌面端

| 总览（曜石黑） | 总览（高级白） |
| --- | --- |
| ![总览-深色](docs/screenshots/pc-overview.png) | ![总览-浅色](docs/screenshots/pc-overview-white.png) |

| 行程 | 充电 |
| --- | --- |
| ![行程](docs/screenshots/pc-drives.png) | ![充电](docs/screenshots/pc-charging.png) |

| 统计 | 车辆 |
| --- | --- |
| ![统计](docs/screenshots/pc-stats.png) | ![车辆](docs/screenshots/pc-vehicle.png) |

| 电池 | 设置 |
| --- | --- |
| ![电池](docs/screenshots/pc-battery.png) | ![设置](docs/screenshots/pc-settings.png) |

### 移动端与登录

| 移动端总览（高级白） | 移动端行程（曜石黑） | 移动端设置（高级白） | 登录 |
| --- | --- | --- | --- |
| ![移动端总览](docs/screenshots/mobile-overview.png) | ![移动端行程](docs/screenshots/mobile-drives.png) | ![移动端设置](docs/screenshots/mobile-settings.png) | ![登录](docs/screenshots/login.png) |

**设计原型**（源码 + 可交互静态预览）：

- 交互原型：[design/prototype/tesla-insight-v3.html](design/prototype/tesla-insight-v3.html)（浏览器直接打开）
- 设计规范：[design/prototype/design-spec.html](design/prototype/design-spec.html)
- 原型源文件：[design/prototype/src/](design/prototype/src/)

---

## 功能特性

### 数据分析（只读 TeslaMate）

| 模块 | 能力 |
| --- | --- |
| 总览 Dashboard | 电量环、可用/额定续航、今日/近 7 日/近 14 日、最近充电、近 7 日里程、今日状态时间轴、最近行程、数据质量告警条、一键刷新 |
| 行程 Drives | 列表时间范围（14/30/90 天、历史全部）+ 地址关键词搜索 + 标签筛选 + 排序 + 加载更多；标签/备注 CRUD；同路线历史；2–5 段多行程对比；轨迹回放（速度/功率着色、进度拖动）；速度/功率/电量/海拔曲线；驾驶评分与急加速/急刹事件（中值平滑 + 连续采样确认抗噪）；能量流拆解（行驶 / 驻车空调 / 电池加热 / 其他驻车 / 回收） |
| 充电 Charging | 充电记录与详情（功率-SOC 曲线、充入续航、损耗率）；手工费用覆盖；分时电价（三档电价 / 围栏 / 时段规则 / 默认电价 / 服务费）；充电类型占比、24 小时时段分布、充电站统计；进行中充电与长时间未闭环识别 |
| 电池 Battery | SOH 趋势、容量估算、充电习惯评分、续航达成率、充电环境（温度/大电流）、标称参数维护 |
| 统计 Stats | 周报 / 月报 / 年报、上期同长度对比、能耗之最、里程与能耗趋势（日/周/月粒度）、温度区间能耗、成本分析与油费等效/碳减排、在线与停放、CSV 导出、分享长图、打印/存为 PDF |
| 车辆 Vehicle | 车辆信息、最后已知位置、远程控制（白名单/二次确认/审计/只读降级）、全量轨迹热力图、停留点聚类与命名、常去地点、行政区足迹、充电地点、数据接入、高德导航外链与可选在线底图 |
| 设置 Settings | 数据源连接状态（PostgreSQL 应用库 / TeslaMate 只读库 / Redis）、外观与偏好（深色 / 高级白 / 跟随系统、单位、多车）、电价与围栏、通道联调、同步与物化快照、告警规则与记录、数据质量、字段完整度、数据规模、保养/保险/年检、关于 |

### 平台能力

- **单账号登录**：scrypt 口令哈希 + HMAC 会话（httpOnly Cookie / Bearer）+ 登录限流 + 登出吊销；未配置 `AUTH_*` 时为本地单用户模式。
- **双主题**：曜石黑（Obsidian）与高级白（Porcelain White）一键切换，支持跟随系统并同步 `theme-color`。
- **移动端体验**：固定底部 5 Tab（安全区/横屏/小屏适配、≥44px 点击区）、左右滑动切换页签（阈值 56px、方向比 1.6、800ms 超时、边缘保护；图表/地图/横向滚动容器/弹层自动忽略）、KeepAlive 页签缓存与轮询恢复、软键盘隐藏底栏、长页面吸顶分区导航。
- **告警与通知**：7 条规则（低电量、未闭环充电、长时间停放、电池健康下降、保养/保险/年检到期），支持飞书 / 企业微信 Webhook 与站内记录。
- **通道诊断**：`/channels/status` 脱敏诊断、`/channels/test` 真实探测 TeslaMate HTTP API 与 Webhook。
- **性能**：app schema 物化快照（日/小时）、轨迹预计算缓存（签名命中）、可选 Redis 缓存（失败自动降级本地 LRU）、只读 SQL 服务端聚合、远端查询超时分级。
- **PWA**：manifest + Service Worker 应用壳离线缓存，支持添加到主屏幕（HTTPS / localhost）。

---

## 功能架构

```mermaid
flowchart LR
  subgraph Client["浏览器 / PWA"]
    Web["Vue 3 SPA<br/>PC 侧边导航 / 移动端底栏 + 滑动切换"]
  end

  subgraph API["apps/api · Express 5"]
    MW["middlewares<br/>requestId / auth / permission / cache-control / error"]
    Modules["业务模块<br/>car · drive · charge · charging-cost · battery · stats<br/>location · setting · alert · command · maintenance<br/>channel · sync · auth"]
    Metric["modules/metric<br/>纯函数指标口径（registry 22 项）"]
    Infra["infra<br/>teslamate（只读 SQL）· prisma（app schema）<br/>cache（LRU + Redis）· teslamate-api · notifier · auth"]
  end

  subgraph Data["数据层"]
    PG_TM[("TeslaMate PostgreSQL<br/>public / private 只读")]
    PG_APP[("PostgreSQL app schema<br/>费用/电价/标注/快照/告警/保养")]
    Redis[("Redis 缓存（可选）")]
  end

  External["TeslaMate HTTP API（可选）<br/>飞书 / 企业微信 Webhook（可选）"]

  Web -->|REST /api/v1| MW --> Modules
  Modules --> Metric
  Modules --> Infra
  Infra -->|只读角色| PG_TM
  Infra -->|读写角色| PG_APP
  Infra --> Redis
  Infra --> External
```

### 关键架构决策

- **数据只读与角色分离**：TeslaMate `public` / `private` 严格只读（只读角色 + `default_transaction_read_only=on` + SQL 守卫）；所有衍生配置只写入独立 `app` schema，不对公共表建外键。
- **指标口径单一来源**：公式只在 `modules/metric` 纯函数实现并登记 registry / 治理文档附录 A，SQL 聚合与纯函数共用阈值常量。
- **服务端聚合**：针对远程数据库高延迟，列表/统计优先列式聚合与物化快照（`app.mv_daily_stats` / `app.mv_hourly_stats`），`app.drive_tracks` 按签名缓存轨迹详情。
- **费用优先级**：手工覆盖 > TeslaMate 覆盖 > 应用分时电价 > TeslaMate 分时电价 > TeslaMate 原生费用；未配置费率返回「不可用」而非 0。
- **坐标与单位**：API 仅输出基础单位与 WGS84 坐标；GCJ-02 转换只在渲染层调用 `utils/geo.ts`。
- **分层与门禁**：`routes → controller → service → repository → infra`；G01–G14 门禁覆盖 lint、类型、架构依赖、SQL 守卫、指标一致性、OpenAPI 契约、覆盖率与构建。

详见 [架构规范与代码门禁](docs/ARCHITECTURE_GOVERNANCE.md) 与 [ADR 决策记录](docs/adr/)。

---

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | Vue 3 `<script setup>` · Vite 7 · Pinia · Vue Router · Axios · 自研 SVG 图表/轨迹组件（无第三方 UI 库） |
| 后端 | Express 5 · TypeScript（NodeNext ESM）· Zod 4 · Prisma 7（`@prisma/adapter-pg`）· Pino |
| 数据 | TeslaMate PostgreSQL（只读）· 应用 PostgreSQL `app` schema · Redis（可选） |
| 地图 | 离线示意底图 + 可选高德 JS API 2.0 底图 + 高德导航外链 |
| 工程 | pnpm workspace · ESLint · Prettier · dependency-cruiser · Vitest · 无头 Chrome E2E · GitHub Actions |

---

## 目录结构

```text
.
├─ .github/workflows/ci.yml     # CI：gate G01–G14 + 格式检查 + Chrome E2E + 密钥扫描
├─ README.md
├─ design/prototype/            # 设计原型（可交互 HTML、设计规范、源文件与构建脚本）
├─ docs/
│  ├─ ARCHITECTURE_GOVERNANCE.md  # 架构规范、门禁与红线
│  ├─ deploy.md                   # 部署与运维（PM2 / Nginx / 鉴权 / 备份）
│  ├─ openapi.json                # OpenAPI 3.1 契约（与路由、共享 DTO 同源）
│  ├─ screenshots/                # README 截图（虚构演示数据）
│  ├─ adr/                        # 架构决策记录 ADR-0001 ~ ADR-0016
│  └─ spec/                       # 产品功能方案、TeslaMate 数据模型说明
└─ src/
   ├─ apps/api/                   # Express API（Prisma 仅管理 app schema）
   │  ├─ prisma/                  # schema + 迁移
   │  └─ src/{config,common,middlewares,infra,modules,routes}
   ├─ apps/web/                   # Vue 3 前端（PC / 移动端响应式, PWA）
   ├─ packages/shared/            # 共享 DTO 类型、错误码、指标注册表、阈值常量
   ├─ packages/config/            # ESLint / TS / Prettier / depcruise 共享配置
   └─ scripts/                    # 门禁检查、OpenAPI 生成、E2E Mock、口令哈希、备份
```

---

## 快速开始（本地开发）

环境要求：**Node.js ≥ 22.18**、**pnpm 12**、可访问的 **TeslaMate PostgreSQL**（另需一个可写的 PostgreSQL `app` schema 角色，推荐角色分离）。

```bash
cd src
pnpm install
cp .env.example .env        # 填写 DATABASE_URL（app schema 读写）、TESLAMATE_DSN（只读）等
pnpm prisma:migrate         # 应用 app schema 迁移
pnpm --filter @tesla-insight/api dev   # API: http://localhost:3000
pnpm --filter @tesla-insight/web dev   # Web: http://localhost:5173（/api 代理到 3000）
```

单进程预览（API 同端口托管构建后的前端）：

```bash
cd src
pnpm start                  # 构建 + 启动 http://localhost:3000
```

> 未配置 `AUTH_*` 环境变量时默认本地单用户模式，直接访问无需登录；需要登录能力时在 `src/.env` 配置 `AUTH_USERNAME`、`AUTH_PASSWORD_HASH`（`pnpm auth:hash '你的密码'`）、`AUTH_SESSION_SECRET`。

---

## 部署

推荐单进程形态：`apps/api` 同时托管 `apps/web/dist` 静态产物，单端口 `:3000`；可选 Redis 缓存、Nginx HTTPS 反代与 PM2 常驻。完整步骤见 **[部署说明 docs/deploy.md](docs/deploy.md)**。

```bash
cd src
cp .env.example .env        # 配置数据库连接（凭据只在本地 .env，禁止入库）
pnpm install --frozen-lockfile
pnpm prisma:migrate
pnpm build                  # 自动 prisma generate → shared → api → web
pnpm pm2:start              # PM2 常驻（ecosystem.config.cjs）
```

公网暴露前请执行：

1. 配置单账号登录 `AUTH_USERNAME` / `AUTH_PASSWORD_HASH` / `AUTH_SESSION_SECRET`；
2. 使用 Nginx 终止 HTTPS 并转发 `X-Forwarded-Proto`（`TRUST_PROXY` 默认 `loopback` 即可让 Cookie 带 `Secure`）；
3. 限制数据库端口只对内网/本机开放；跨公网时使用 TLS（PostgreSQL `sslmode=require`、Redis `rediss://`）；
4. 定期备份 `app` schema：`pnpm backup:app`（需要 `pg_dump`）。

内置后台任务随进程运行：电池快照采集（10 分钟）、告警评估（15 分钟）、物化快照刷新（默认 15 分钟，可用 `SYNC_REFRESH_INTERVAL_MINUTES` 调整）。

### 关键环境变量

| 变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | 应用库连接串（`app` schema 读写），必需 |
| `TESLAMATE_DSN` | TeslaMate 只读连接串，必需（建议带 `default_transaction_read_only=on`） |
| `PORT` / `LOG_LEVEL` | 服务端口（默认 3000）/ 日志级别 |
| `AUTH_USERNAME` / `AUTH_PASSWORD_HASH` / `AUTH_SESSION_SECRET` | 单账号登录（三项齐备启用；否则本地单用户模式） |
| `AUTH_SESSION_TTL_HOURS` | 会话有效期（默认 168 小时） |
| `REDIS_URL` | 可选 Redis 缓存（未配置或不可用时自动降级进程内 LRU） |
| `SYNC_REFRESH_INTERVAL_MINUTES` | 物化快照刷新间隔（默认 15） |
| `TRUST_PROXY` | 反向代理信任策略（默认 `loopback`，同机 Nginx） |
| `AMAP_WEB_KEY` / `AMAP_SECURITY_CODE` | 可选高德 JS API 2.0 Key 与安全密钥（未配置使用离线示意底图） |
| `TESLAMATE_API_URL` / `TESLAMATE_API_TOKEN` | 可选 TeslaMate HTTP API（实时状态 / 远程命令通道） |
| `FEATURE_REMOTE_COMMAND` | 远程命令开关（默认 `false`） |
| `FEISHU_WEBHOOK_URL` / `WECOM_WEBHOOK_URL` | 可选告警推送 Webhook |

完整样例见 [src/.env.example](src/.env.example)。

---

## 质量保障

```bash
cd src
pnpm gate          # lint · typecheck · arch · prisma validate · SQL/指标/OpenAPI 检查 · 单测 · 覆盖率 · build
pnpm e2e           # 前端 E2E（Mock API + 无头 Chrome，8 个场景）
pnpm check:openapi # OpenAPI 契约与路由/共享 DTO 一致性
pnpm openapi:generate  # 重新生成 docs/openapi.json
pnpm check:coverage    # 覆盖率门禁（全局行 ≥70%，modules/metric ≥90%）
```

- 单元测试：shared + API + web（含指标口径、防噪算法、滑动阈值、周期截断等）。
- 契约检查：OpenAPI 3.1 操作与 Express 路由、共享 DTO 导出类型一一对应。
- 前端 E2E：总览、行程回放/对比、充电分析、电池评分、统计年报/粒度、停留点命名、设置电价/通道/同步、移动端底栏。
- CI：`.github/workflows/ci.yml` 在 push / PR 时运行 gate、格式检查、Chrome E2E 与 gitleaks 密钥扫描。

---

## 文档索引

| 文档 | 说明 |
| --- | --- |
| [部署说明](docs/deploy.md) | 首次部署、PM2 / 单命令 / Nginx HTTPS、登录鉴权、备份与日志、自检清单 |
| [架构规范与代码门禁](docs/ARCHITECTURE_GOVERNANCE.md) | 分层、命名、数据访问、指标口径、G01–G14 门禁与红线 |
| [产品功能方案](docs/spec/product-feature-plan.md) | 数据盘点、M1–M10 功能、指标公式、路线图 |
| [TeslaMate 数据模型](docs/spec/teslamate-database-schema.md) | TeslaMate 22 张表字段、索引与扩展对象 |
| [OpenAPI 契约](docs/openapi.json) | REST API 契约基线 |
| [ADR 决策记录](docs/adr/) | 架构决策 ADR-0001 ~ ADR-0016 |
| [交互原型](design/prototype/tesla-insight-v3.html) | 静态可交互原型（设计基线） |

---

## 说明

- 本项目为个人自用工具，与 Tesla / TeslaMate 官方无关；TeslaMate 的 `public` / `private` 表保持严格只读，所有衍生数据写入独立 `app` schema。
- 仓库内示例数据、截图、测试夹具中的地点、VIN、坐标、域名与账号均为虚构演示数据；请勿在 Issue / PR 中粘贴真实车辆数据、日志或凭据。
- 凭据一律通过环境变量注入，`src/.env` 已被 `.gitignore` 忽略；如曾意外提交密钥，请立即轮换。
- 修改架构分层、数据访问边界、指标口径或门禁级别前请先阅读 [ARCHITECTURE_GOVERNANCE.md](docs/ARCHITECTURE_GOVERNANCE.md) 并记录 ADR。
