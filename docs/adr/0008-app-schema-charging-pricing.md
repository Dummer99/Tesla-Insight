# ADR-0008 分时电价与地理围栏配置（app schema 自有配置与 TOU 费用计算）

- 状态：已接受
- 日期：2026-12-30
- 决策者：架构负责人（本项目单人维护）

## 背景

M4 费用类功能依赖分时电价（TOU）与地理围栏配置。TeslaMate 中文版扩展提供了 `public.tou_rates` / `public.tou_settings` / `public.geofences`，但 `public` schema 属只读数据底座（治理红线 §9 第 9 条，且不可豁免），本项目不得向其写入配置。实测库中这些表均为空，导致费用指标只能是 `RATE_NOT_CONFIGURED`。

## 决策

在 `app` schema 新建本项目自有的电价配置（迁移 `20261230050000_charging_tou_config`）：

1. **`app.charging_geofences`**：围栏（`name`、`latitude`/`longitude` WGS84、`radius_m`、固定电价 `cost_per_unit`、单次服务费 `session_fee`、`billing_type` 仅支持 `per_kwh`）。
2. **`app.tou_rates`**：分时时段电价（`geofence_id` 可空 = 全局规则，`hour_start`/`hour_end` Asia/Shanghai 本地小时半开区间 [start, end)，`rate` 元/kWh，`weekday_mask` 位掩码 bit0=周一…bit6=周日 默认 127，`apply_to_dc` 是否适用直流，`label` 峰/平/谷）。`geofence_id` 为 app 内部外键（`ON DELETE CASCADE`），语义等价于 TeslaMate 的 `tou_rates`。
3. **`app.charging_settings`**：单行默认电价 `default_rate`（null = 未设置）。

**TOU 费用计算口径**（纯函数实现于 `charging-cost.tou.ts`，单测覆盖）：

- 能量拆分：在 SQL 中按 `charges.charge_energy_added` 累计值差分（`LAG` 窗口函数），按 Asia/Shanghai 本地星期与小时聚合为电量桶（`tou-buckets.sql`，遵循 ADR-0006 SQL 镜像 TS 口径；实测逐行拉取明细在远程链路上超时，聚合后仅数行）；TS 纯函数 `bucketEnergyByHourSlot` 保留同一口径并单测对齐；当 `charging_processes.charge_energy_added` 存在时作为权威总电量，对桶电量按比例归一化（实测 `charges.charge_energy_added` 累计基线可能非零）；
- 围栏匹配：充电起始位置（`charging_processes.position_id → positions.lat/lng`）落在某围栏半径内则匹配，多个命中取半径最小者；
- 每小时电价解析优先级（逐小时）：
  1. 匹配围栏的 `tou_rates` 规则（小时区间 + 星期 + 直流适用性）；
  2. 匹配围栏的固定电价 `cost_per_unit`；
  3. 全局 `tou_rates` 规则（`geofence_id IS NULL`，同样受直流适用性约束）；
  4. `app.charging_settings.default_rate`；
  5. 以上皆无 → 该次充电 TOU 结果为 null（不伪造 0）；
- 任一有电量的时段无法定价 → 整次充电不给 TOU 费用（避免半价汇总误导）；
- 命中围栏时加收一次 `session_fee`；按 label 聚合输出峰/平/谷拆分明细（电量、费用、加权均价）。
- 时段规则校验：同一作用域（同围栏或同为全局）的小时区间不允许重叠（409 CONFLICT）；`hour_start < hour_end` 且范围 0..24。

**费用来源总优先级**（更新 `charging-cost` 统一解析）：

`app 手工覆盖` > `TeslaMate 公开覆盖表` > **`应用 TOU 计算（app_tou）`** > `TeslaMate 公开 TOU 结果（cost_tou）` > `TeslaMate 原生 cost` > 未配置（`RATE_NOT_CONFIGURED`）。

**接入点**：充电列表/详情、统计报表成本分析（`cost.per_km`）、`/charging-cost/status`（返回 app / teslamate 两组计数与合并后的 configured）；充电详情响应新增 `touBreakdown`（峰/平/谷明细）与 `sessionFeeYuan`。配置变更后按前缀失效充电/统计/费用缓存。

**明确边界**：不写 `public.geofences` / `public.tou_rates` / `public.tou_settings`，TeslaMate CN 扩展的 TOU 触发器保持原样（其结果仍作为公开 TOU 来源只读参与优先级）；`billing_type=per_minute` 暂不支持（API 校验仅接受 `per_kwh`）。

## 备选方案与放弃原因

- 直接写 `public.tou_rates`/`public.geofences`：违反只读红线且不可豁免，放弃。
- 只读展示 TeslaMate 的公开 TOU 结果：当前表为空、用户无法配置，费用功能永远不可用，放弃。
- 引入外部计费服务：个人自用过度设计，放弃。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 数据：三张新表位于 `app` schema，`tesla_app` 角色持有，不影响 TeslaMate 升级；配置规模极小（围栏/规则数十条）。
- 性能：TOU 计算仅在费用解析时读取相关充电过程的聚合电量桶（按 `charging_process_id` 过滤、服务端聚合后通常每过程 ≤ 数行，每批 10 个过程，≤ 5000 行），配置缓存 10 分钟并在写操作后失效。
- 安全：配置写入仅经 `/charging-cost/*`（`charging-cost:write` 权限码），全部入 `app` schema。

## 落地与回滚

迁移已应用；回滚删除对应路由与三张 `app` 表即可，不影响 TeslaMate 数据与历史 `app` 费用覆盖。
