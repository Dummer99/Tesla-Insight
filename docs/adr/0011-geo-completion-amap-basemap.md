# ADR-0011 地理补全（停留点聚类 / 围栏命名复用 / 高德在线底图切换）

- 状态：已接受
- 日期：2026-12-31
- 决策者：架构负责人（本项目单人维护）

## 背景

地理模块已有热力网格、常去地点（按地址聚合）、行政区足迹与充电地点；缺少停留点聚类与地址命名能力，地图始终是离线 SVG 示意底图。需求：停留点聚类、地址管理（可复用 app 围栏命名）、在线瓦片地图需 ADR + Key，现有高德外链不变，支持高德地图切换。

## 决策

### 1. 停留点聚类（`GET /api/v1/location/stay-points`）

- 只读 SQL `location/stay-points.sql`：以行程终点地址为停留候选，聚合到访次数与停留时长（`end_date` 到下一次行程 `start_date` 的间隔，`LEAD` 窗口），并带出地址坐标与地址标签。
- 纯函数 `location.stay.ts`（单测覆盖）：
  - 并查集按坐标连通分量聚类，阈值 `STAY_CLUSTER_RADIUS_M = 180` 米；
  - 质心按到访次数加权；只保留到访次数 ≥ `STAY_MIN_VISITS = 2` 的簇，按到访次数、停留时长、名称排序，最多 12 个；
  - 命中的 app 围栏（质心落在 `app.charging_geofences` 半径内，多个取半径最小者）复用其名称作为 `name` 与 `isNamed=true`、`geofenceId`；否则使用主地址标签；
  - 建议半径：命中围栏取其半径，否则按簇跨度加 60 m 并取整（120–1000 m）。
- **地址管理 = 复用 app 围栏**：`PUT /api/v1/location/stay-points/name`（`{ carId, geofenceId?, name, latitude, longitude, radiusM? }`）：传 `geofenceId` 时重命名该围栏（保留半径/电价/服务费）；否则在 `app.charging_geofences` 新建仅用于命名的围栏（无电价配置）。写入统一经 `charging-cost` 服务（不新增表/迁移、不写 `public`），并失效充电/费用/位置缓存（`insight:location:`）。

### 2. 在线底图（高德地图 JS API 2.0，可选切换）

- **Key 仅来自环境变量**：`AMAP_WEB_KEY`（Web 端 Key）与可选 `AMAP_SECURITY_CODE`（`securityJsCode`），登记于 `config/env.ts` 与 `.env.example`，不落库、不硬编码、不下发未配置状态下的任何外部请求。`GET /api/v1/settings/map-config` 返回 `{ provider: 'amap' | 'none', amapKey, securityCode, note }`。
- **默认离线**：全局偏好 `mapProvider: 'schematic' | 'amap'`（localStorage，默认 `schematic`）。未配置 Key 时地图卡片显示「未配置 AMAP_WEB_KEY · 离线示意底图」，切换按钮给出提示并保持示意底图；已配置时用户可在轨迹回放（`TrackMap`）与全量热力图（`HeatmapMap`）卡片切换。
- **按需加载**：仅当用户主动切到「高德地图」时动态注入 `https://webapi.amap.com/maps?v=2.0&key=…`（单例 `composables/use-amap.ts`），不引入第三方 npm 依赖；脚本加载失败回退示意底图并提示。默认示意底图页面不向高德域名发起任何请求（最小披露）。
- **坐标合规**：所有坐标进入底图前在渲染层经 `wgs84ToGcj02` 转换，不回写数据库/API（G13）；高德深色样式 `amap://styles/dark` 随主题保持视觉一致。
- **渲染范围**：轨迹回放底图绘制完整轨迹、已行驶轨迹（随回放进度）、起终点、驾驶事件点与当前点；热力图底图绘制网格圆点（大小/透明度按 `log(samples)`）。回放/进度/统计控件与示意模式共用。
- **现有高德外链不变**：车辆位置「在高德地图打开」（`uri.amap.com/marker`）名称、行为与 WGS84→GCJ-02 转换保持原样，不依赖 JS Key。

## 备选方案与放弃原因

- 新增 `app.favorite_places` 表维护地址簿：与 `app.charging_geofences` 语义重复（名称+中心+半径）且需额外同步；复用围栏即可统一「围栏命名 / 停留点命名 / 电费配置」，放弃。
- 在 `positions` 上做 DBSCAN 停留检测：远程链路扫描成本高、噪声敏感；以行程终点地址 + 停留时长聚类可解释且数据量小，放弃。
- 引入 Leaflet/MapLibre + OpenStreetMap 公共瓦片：国内可达性与合规性不确定、增加依赖体积；需求已指定高德切换，放弃。
- 将高德 Key 写入数据库或前端构建常量：Key 属部署配置，环境变量单一来源即可轮换；构建常量会令 Key 固化进镜像，放弃。
- 使用高德 HeatMap 插件：需额外加载插件且样式不易统一；用 CircleMarker 近似即可展示密度，放弃。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 数据：无新表/迁移；命名写入既有 `app.charging_geofences`。
- 性能：停留点 SQL 聚合只返回地址级少量行（≤ 500 上限），结果缓存 10 分钟并在围栏写入后失效；AMap 脚本仅在切换后加载一次（单例）。
- 运维：部署高德底图只需在 `src/.env` 配置 `AMAP_WEB_KEY`（及可选 `AMAP_SECURITY_CODE`），无需重新构建前端。
- 安全/隐私：Web Key 由高德控制台域名白名单约束；默认不加载外部资源；写入仅经校验后的 API 进入 `app` schema，`public` 仍只读。

## 落地与回滚

增量实现；未配置 Key 时行为与现状完全一致。回滚移除 `stay-points` 路由、地图切换组件与 `map-config` 接口即可，无数据影响。
