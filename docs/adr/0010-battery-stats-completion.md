# ADR-0010 电池与统计补全（温度区间能耗、充电习惯评分、年度报告、趋势粒度、油费等效）

- 状态：已接受
- 日期：2026-12-31
- 决策者：架构负责人（本项目单人维护）

## 背景

统计页仅支持周报/月报与「按日」趋势，电池页缺少对充电习惯的量化评分，成本分析缺少与燃油车的对照。需在不新增外部依赖、不写 `public` schema 的前提下补齐：温度区间能耗分析、充电习惯评分（必须登记附录 A 与 registry）、年度报告（`period=year`）、趋势粒度切换 UI、油费等效指标。

## 决策

1. **温度区间能耗（`GET /stats/report` 新增 `tempConsumption` 字段）**
   - 新增只读聚合 SQL `stats/temp-consumption.sql`（`report` 查询类型，10s statement_timeout）：按行程对 `positions.power` 做梯形积分（相邻点间隔 ≤ 60 s），以 `drives.outside_temp_avg` 分为 5 个桶：`lt0`(<0°C)、`0_10`、`10_20`、`20_30`、`ge30`(≥30°C)；仅统计里程 ≥ 0.1 km 且车外温度有效的行程。
   - 桶能耗 = 桶总净耗电 ÷ 桶总里程，复用 `computeEnergyConsumption`（口径同 `energy.consumption`，遵循 ADR-0006 SQL 聚合 + TS 纯函数）；缺温度/短途/无采样行程计入 `tripsExcluded`。
   - 前端统计页新增 `TempConsumptionCard`（c12，横条对比各温度桶）并随报告周期联动。
2. **充电习惯评分（新指标 `charging.habit_score`，owner `battery`）**
   - 纯函数 `computeChargingHabitScore`：`100 − 低电量(<20%)充电占比×40 − 直流快充占比×20`，四舍五入取整并截断到 [0, 100]；无已完成充电返回 `null`（不伪造 100 分）。
   - 权重与低电量阈值集中到 `packages/shared/src/metrics/thresholds.ts`（`CHARGING_HABIT_SCORE_WEIGHTS`、`HABIT_LOW_SOC_PCT`），已在附录 A 与 registry 登记；`BatteryOverviewResponse.habitScore` 返回评分、两项占比与 `DATA_NOT_READY` 标记。
   - 电池页「充电习惯」卡展示评分、低电量占比与直流占比。
3. **年度报告（`period=year`）**
   - `PeriodKind` / `ReportPeriodKind` 扩展为 `week | month | year`；`getShanghaiPeriodRange('year', anchor)` 使用 Asia/Shanghai 自然年 `[yyyy-01-01, (yyyy+1)-01-01)`，key 为四位年份、label 为 `yyyy 年`。
   - 环比默认对比上一年（`getPreviousPeriodRange`），趋势默认粒度按月（12 个桶）；分享长图标题映射为「年报」。
4. **趋势粒度切换 UI**
   - 统计页控制条新增「趋势粒度：日 / 周 / 月」分段；默认周报/月报=日、年报=月，可手动覆盖（切换报告周期时重置）；`TrendKmCard` / `ConsumptionTrendCard` 按粒度显示 x 轴标签（日/周 `MM/DD`、月 `YY/MM`）与文案。
5. **油费等效（新指标 `cost.fuel_equivalent`，owner `stats`）**
   - 纯函数 `computeFuelEquivalent`：等效油费 = `里程/100 × 7.5 L/100km × 7.8 元/L`；预计节省 = 等效油费 − 实际电费（实际电费口径同 `cost.per_km`）。电费未配置时仍给出等效油费，但节省返回 `null` 并标记 `RATE_NOT_CONFIGURED`（不伪造）。
   - 油耗/油价参数集中在 thresholds（`FUEL_CONSUMPTION_L_PER_100KM`、`FUEL_PRICE_YUAN_PER_L`），已在附录 A 与 registry 登记；报告响应新增 `fuelEquivalent`，成本卡展示「等效油费（同里程）」与「预计节省（油费 − 电费）」。

## 备选方案与放弃原因

- 温度区间能耗在应用层拉取所有行程采样后聚合：远程链路逐行传输开销大（见 ADR-0004/0008），放弃；SQL 聚合后仅返回 ≤ 5 行。
- 在数据库物化温度分桶：当前数据规模小且需处理进行中/重采样，暂不引入物化视图，放弃。
- 充电习惯评分加入满充/夜间充电等因子：缺乏电池化学体系（LFP/NMC）信息，满充并非对所有车型都是负向习惯，放弃；保留低电量与直流占比两个可解释因子。
- 油费等效按分时电价/夜间电价细分：等效燃油成本与充电时段无关，只需里程与固定参数，放弃。
- 年度报告用前端拼接多次月报：接口不统一且环比/排行逻辑重复，放弃；直接扩展周期计算。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 指标台账新增 2 项（registry 与附录 A 同步为 22 项），既有指标口径不变。
- 性能：年报与温度分桶查询均为只读 SQL 聚合（返回 ≤ 12 / ≤ 5 行），沿用报告 30 分钟缓存；实测年报冷查询约 3.6s，命中缓存 < 10ms。趋势粒度切换复用既有 `/stats/trend`。
- 数据：无新增表/迁移，全部只读 `public` schema。
- 前端仅新增组件与卡片，不改变既有布局栅格（统计页 c7+c5 / c8+c4 / c12 / c4+c4+c4）。

## 落地与回滚

纯增量实现；回滚删除新增响应字段/卡片与两个 registry 指标即可，不影响历史数据。
