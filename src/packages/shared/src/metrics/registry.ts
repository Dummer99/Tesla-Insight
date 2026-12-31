/**
 * 指标口径注册表 —— 与 docs/ARCHITECTURE_GOVERNANCE.md 附录 A 必须完全一致（G12 校验）。
 *
 * 说明：本文件只做声明，不含计算公式实现；公式实现位于 apps/api/src/modules/metric（纯函数）。
 * check-metrics.mjs 通过 `id: '...'` 字面量解析本表。
 */
export type MetricOwner = 'stats' | 'drive' | 'charge' | 'charging-cost' | 'battery';

export interface MetricDefinition {
  /** 指标 ID：domain.metric，登记于附录 A */
  readonly id: string;
  readonly name: string;
  /** 基础单位（API 输出单位） */
  readonly unit: string;
  readonly precision: number;
  readonly formula: string;
  readonly source: string;
  readonly owner: MetricOwner;
  readonly boundary: string;
}

export const METRIC_DEFINITIONS = [
  {
    id: 'energy.consumption',
    name: '百公里能耗',
    unit: 'Wh/km',
    precision: 1,
    formula: 'ΣΔkWh / Σkm × 100',
    source: 'drives（优先 usable_battery_level 差值）',
    owner: 'stats',
    boundary: '距离 < 0.1 km 不计入',
  },
  {
    id: 'energy.trip_kwh',
    name: '行程耗电',
    unit: 'kWh',
    precision: 2,
    formula: '(startUsable% − endUsable%) × usableKwh / 100',
    source: 'drives + car_settings.usable_kwh_new',
    owner: 'drive',
    boundary: '容量未配置时用 rated_range 反推并标记',
  },
  {
    id: 'energy.display',
    name: '表显能耗',
    unit: 'Wh/km',
    precision: 1,
    formula: 'Σ(power × Δt) / distance',
    source: 'positions',
    owner: 'drive',
    boundary: '相邻点间隔 > 60 s 剔除',
  },
  {
    id: 'energy.regen_ratio',
    name: '能量回收占比',
    unit: '%',
    precision: 1,
    formula: 'Σ|power<0 积分| / Σ|总耗电|',
    source: 'positions',
    owner: 'drive',
    boundary: 'power 全空时返回 DATA_NOT_READY',
  },
  {
    id: 'energy.climate_share',
    name: '空调耗电占比',
    unit: '%',
    precision: 1,
    formula: '空调开启区间积分 / 总耗电',
    source: 'positions',
    owner: 'drive',
    boundary: 'is_climate_on 为空不计入',
  },
  {
    id: 'charging.loss_rate',
    name: '充电损耗率',
    unit: '%',
    precision: 1,
    formula: '(used − added) / used × 100',
    source: 'charging_processes',
    owner: 'charge',
    boundary: 'used 为空返回 null',
  },
  {
    id: 'charging.avg_power',
    name: '平均充电功率',
    unit: 'kW',
    precision: 1,
    formula: 'charge_energy_added / (duration_min/60)',
    source: 'charging_processes',
    owner: 'charge',
    boundary: '进行中行程用当前时长并标记',
  },
  {
    id: 'charging.peak_power',
    name: '峰值充电功率',
    unit: 'kW',
    precision: 0,
    formula: 'max(charger_power)',
    source: 'charges',
    owner: 'charge',
    boundary: '—',
  },
  {
    id: 'charging.tou_cost',
    name: '分时充电费用',
    unit: '元',
    precision: 2,
    formula: '读 charging_processes_tou_cost.cost_tou；覆盖表优先',
    source: 'TOU 扩展表 + 覆盖表',
    owner: 'charging-cost',
    boundary: '未配置电价 → RATE_NOT_CONFIGURED，禁止 0',
  },
  {
    id: 'battery.soh',
    name: '电池健康度',
    unit: '%',
    precision: 1,
    formula: 'rated_range@SOC≥95% / 标称续航 × 100',
    source: 'app.battery_snapshots',
    owner: 'battery',
    boundary: '样本 < 5 → 单点；标称值取 usable_kwh_new 反推',
  },
  {
    id: 'battery.range_achievement',
    name: '续航达成率',
    unit: '比值',
    precision: 2,
    formula: 'Σ实际里程 / Σ表显续航下降',
    source: 'drives',
    owner: 'battery',
    boundary: '分母 ≤ 0 的行程剔除',
  },
  {
    id: 'battery.capacity_est',
    name: '可用容量估算',
    unit: 'kWh',
    precision: 1,
    formula: 'ΔkWh / ΔSOC × 100',
    source: 'charging_processes',
    owner: 'battery',
    boundary: '仅取 ΔSOC ≥ 30% 的样本',
  },
  {
    id: 'driving.score',
    name: '驾驶评分',
    unit: '分',
    precision: 0,
    formula: '100 − (急加速×2 + 急刹×3 + 超速占比×50 + 怠速占比×20)，下限 0',
    source: 'positions',
    owner: 'drive',
    boundary: '权重与阈值进 registry，可配置',
  },
  {
    id: 'driving.hard_accel',
    name: '急加速次数',
    unit: '次',
    precision: 0,
    formula: 'dv/dt > 0.3g 片段数',
    source: 'positions',
    owner: 'drive',
    boundary: '相邻间隔 > 10 s 剔除',
  },
  {
    id: 'driving.hard_brake',
    name: '急刹次数',
    unit: '次',
    precision: 0,
    formula: 'dv/dt < −0.35g 片段数',
    source: 'positions',
    owner: 'drive',
    boundary: '同上',
  },
  {
    id: 'driving.overspeed_ratio',
    name: '超速时长占比',
    unit: '%',
    precision: 1,
    formula: '超速时长 / 行驶时长',
    source: 'positions',
    owner: 'drive',
    boundary: '阈值默认 120 km/h',
  },
  {
    id: 'cost.per_km',
    name: '每公里成本',
    unit: '元/km',
    precision: 2,
    formula: 'Σ费用 / Σ里程',
    source: 'charging_processes（费用口径同 charging.tou_cost）',
    owner: 'stats',
    boundary: '家充/公充分开统计',
  },
  {
    id: 'carbon.saved',
    name: '碳减排',
    unit: 'kg',
    precision: 1,
    formula: '里程 × 0.192 kg CO₂/km',
    source: 'drives + 配置参数',
    owner: 'stats',
    boundary: '参数进 registry，可配',
  },
  {
    id: 'cost.fuel_equivalent',
    name: '油费等效',
    unit: '元',
    precision: 2,
    formula: '里程/100 × 7.5 L/100km × 7.8 元/L（等效油费；节省 = 等效油费 − 实际电费）',
    source: 'drives + 费用口径（同 charging.tou_cost）+ 配置参数',
    owner: 'stats',
    boundary: '实际电费未配置时节省为 null；油耗/油价参数进 registry，可配',
  },
  {
    id: 'charging.habit_score',
    name: '充电习惯评分',
    unit: '分',
    precision: 0,
    formula: '100 − 低电量(<20%)充电占比×40 − 直流快充占比×20，下限 0',
    source: 'charging_processes + charges',
    owner: 'battery',
    boundary: '无已完成充电 → null；权重进 registry，可配置',
  },
  {
    id: 'state.online_rate',
    name: '在线率',
    unit: '%',
    precision: 1,
    formula: 'Σonline 时长 / 总时长',
    source: 'states',
    owner: 'stats',
    boundary: '进行中状态按当前时间截断',
  },
  {
    id: 'state.idle_hours',
    name: '停放时长',
    unit: 'h',
    precision: 1,
    formula: 'Σoffline 时长',
    source: 'states',
    owner: 'stats',
    boundary: '无 asleep 时以 offline 近似并在文案标注',
  },
] as const satisfies readonly MetricDefinition[];

export type MetricId = (typeof METRIC_DEFINITIONS)[number]['id'];

export const METRIC_REGISTRY: ReadonlyMap<string, MetricDefinition> = new Map(
  METRIC_DEFINITIONS.map((definition) => [definition.id, definition]),
);

export function isRegisteredMetricId(id: string): id is MetricId {
  return METRIC_REGISTRY.has(id);
}
