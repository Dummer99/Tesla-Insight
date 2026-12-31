# ADR-0003 阶段一图表与轨迹渲染采用封装 SVG 组件

- 状态：已接受
- 日期：2026-12-30
- 决策者：架构负责人（本项目单人维护）

## 背景

- 视觉基线 `design/prototype` 的柱状图、曲线图、轨迹图均为定制 SVG（渐变圆角柱、平滑曲线面积渐变、虚线均值线、WGS84 轨迹投影 + 起终点标注、悬浮 tooltip）。
- 治理文档 §6 要求图表/地图统一封装在 `components/charts`、`components/map`，页面不得直接操作图表/地图实例；技术栈列有 ECharts。
- 阶段一（MVP）图表类型仅柱状图、单/多序列曲线图、24h 时间轴、静态轨迹图；性能预算为首屏 JS（gzip）≤ 300 KB、单路由 chunk ≤ 150 KB。

## 决策

- 在 `apps/web/src/components/charts` 实现 `BarChart.vue`、`CurveChart.vue`、`TimelineBar.vue`，在 `apps/web/src/components/map` 实现 `TrackMap.vue`，均为**纯 SVG 渲染的封装组件**：
  - 颜色/字号全部取自 `styles/tokens.css` 的设计令牌，深浅主题随 CSS 变量自动切换；
  - 统一内置 tooltip、空态、点数量上限与降采样入口（服务端已降采样：轨迹 ≤ 800 点，曲线 LTTB ≤ 400 点）；
  - 页面组件只传数据，不直接操作 SVG/DOM。
- 阶段一不引入 ECharts 运行时（依赖保留在 `apps/web/package.json`）；阶段二如需更复杂图表（热力图、仪表盘、自定义仪表板），新增封装 ECharts 组件并遵守同一 theme/tooltip/空态约定。
- `TrackMap` 直接以 WGS84 坐标做等距圆柱投影渲染，不依赖在线底图；GCJ-02 转换仅保留在 `utils/geo.ts`，供后续接入国内在线底图/导航跳转时在渲染层使用。

## 备选方案与放弃原因

- ECharts 实现全部图表：样式与原型差异较大（渐变圆角柱、特定平滑曲线、原型级 tooltip），且会显著增加首屏/路由 chunk 体积，阶段一收益低，放弃。
- 引入在线地图 SDK（高德/MapLibre）：需要 Key/网络与瓦片服务，且原型本身为示意底图，纳入阶段二地图专题（需另提 ADR），放弃。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 架构：图表/地图能力收敛在 `components/charts`、`components/map`，与治理文档封装要求一致；无新增依赖。
- 数据：仅消费 API 已返回的基础单位与 WGS84 坐标；前端不重算业务指标。
- 性能：首屏 JS gzip 约 79 KB；各页面路由 chunk gzip 3–8 KB；图表为响应式 `ResizeObserver` + 纯计算渲染。
- 运维 / 安全：无外部网络请求（无第三方地图/字体 CDN），Manrope 字体内置于构建产物。

## 落地与回滚

已随阶段一落地；回滚或升级为 ECharts 时保持组件对外 props 不变即可平滑替换页面。
