import type { TouBreakdownSegment } from '@tesla-insight/shared';
import { haversineMeters, roundTo } from '../../common/utils/index.js';

/**
 * 应用自有分时电价（TOU）计算 —— 纯函数域（ADR-0008）。
 * 小时归属统一使用 Asia/Shanghai（UTC+8，无夏令时）；规则区间为半开区间 [hourStart, hourEnd)。
 */

const SHANGHAI_OFFSET_MS = 8 * 3600_000;

export interface TouGeofenceConfig {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  costPerUnit: number | null;
  sessionFee: number | null;
}

export interface TouRateRule {
  id: number;
  geofenceId: number | null;
  hourStart: number;
  hourEnd: number;
  rate: number;
  weekdayMask: number;
  applyToDc: boolean;
  label: string | null;
}

export interface TouSamplePoint {
  timestampMs: number;
  energyAddedKwh: number | null;
  isDc: boolean | null;
}

export interface TouGeoPoint {
  latitude: number;
  longitude: number;
}

export interface TouPricingConfig {
  geofences: readonly TouGeofenceConfig[];
  rules: readonly TouRateRule[];
  defaultRate: number | null;
}

export interface TouHourSlot {
  hour: number;
  /** 0 = 周一 … 6 = 周日 */
  weekdayBit: number;
}

export interface TouEnergyBucket extends TouHourSlot {
  energyKwh: number;
}

export interface ResolvedHourlyRate {
  rate: number;
  label: string;
}

export interface TouCostResult {
  amountYuan: number;
  breakdown: TouBreakdownSegment[];
  sessionFeeYuan: number;
  matchedGeofenceId: number | null;
}

export interface ComputeTouCostForBucketsInput {
  /** 按（星期, 小时）聚合后的电量桶（可由 SQL 聚合或纯函数 bucketEnergyByHourSlot 产生） */
  buckets: readonly TouEnergyBucket[];
  isDc: boolean;
  position: TouGeoPoint | null;
  config: TouPricingConfig;
  /**
   * 充电过程权威总电量（charging_processes.charge_energy_added）。
   * 提供时按比例归一化各小时桶电量（消除采样累计基线差异），并以其作为拆分总额。
   */
  expectedEnergyKwh?: number | null;
}

/** 时间戳 → Asia/Shanghai 本地小时与星期位 */
export function toShanghaiHourSlot(timestampMs: number): TouHourSlot {
  const shifted = new Date(timestampMs + SHANGHAI_OFFSET_MS);
  const weekday = (shifted.getUTCDay() + 6) % 7;
  return { hour: shifted.getUTCHours(), weekdayBit: weekday };
}

/** 匹配命中的地理围栏：距离 ≤ 半径，多个命中取半径最小者（并列取 id 最小者） */
export function matchGeofence(
  point: TouGeoPoint | null,
  geofences: readonly TouGeofenceConfig[],
): TouGeofenceConfig | null {
  if (!point) return null;
  let matched: TouGeofenceConfig | null = null;
  for (const geofence of geofences) {
    const distance = haversineMeters(
      point.latitude,
      point.longitude,
      geofence.latitude,
      geofence.longitude,
    );
    if (distance > geofence.radiusM) continue;
    if (
      matched === null ||
      geofence.radiusM < matched.radiusM ||
      (geofence.radiusM === matched.radiusM && geofence.id < matched.id)
    ) {
      matched = geofence;
    }
  }
  return matched;
}

/**
 * 充电采样 → 按（星期, 小时）聚合的充入电量桶。
 * charge_energy_added 为充电过程内的累计值：逐采样差分得到每段增量，归属到该采样时刻。
 */
export function bucketEnergyByHourSlot(samples: readonly TouSamplePoint[]): TouEnergyBucket[] {
  const ordered = [...samples].sort((a, b) => a.timestampMs - b.timestampMs);
  const buckets = new Map<string, TouEnergyBucket>();
  let peakCumulative = 0;

  for (const sample of ordered) {
    if (sample.energyAddedKwh === null || !Number.isFinite(sample.energyAddedKwh)) continue;
    const cumulative = Math.max(0, sample.energyAddedKwh);
    if (cumulative <= peakCumulative) continue;
    const delta = cumulative - peakCumulative;
    peakCumulative = cumulative;

    const slot = toShanghaiHourSlot(sample.timestampMs);
    const key = `${slot.weekdayBit}:${slot.hour}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.energyKwh += delta;
    } else {
      buckets.set(key, { ...slot, energyKwh: delta });
    }
  }

  return [...buckets.values()]
    .filter((bucket) => bucket.energyKwh > 1e-9)
    .sort((a, b) => a.weekdayBit - b.weekdayBit || a.hour - b.hour);
}

function ruleMatchesSlot(rule: TouRateRule, slot: TouHourSlot, isDc: boolean): boolean {
  if (slot.hour < rule.hourStart || slot.hour >= rule.hourEnd) return false;
  if ((rule.weekdayMask & (1 << slot.weekdayBit)) === 0) return false;
  if (isDc && !rule.applyToDc) return false;
  return true;
}

function findRule(
  rules: readonly TouRateRule[],
  scopeGeofenceId: number | null,
  slot: TouHourSlot,
  isDc: boolean,
): TouRateRule | null {
  for (const rule of rules) {
    if (rule.geofenceId !== scopeGeofenceId) continue;
    if (ruleMatchesSlot(rule, slot, isDc)) return rule;
  }
  return null;
}

/**
 * 单个小时桶的电价解析优先级（ADR-0008）：
 * 1. 匹配围栏的时段规则；2. 匹配围栏的固定电价；3. 全局时段规则；4. 默认电价；否则 null。
 */
export function resolveHourlyRate(
  slot: TouHourSlot,
  isDc: boolean,
  matchedGeofence: TouGeofenceConfig | null,
  config: TouPricingConfig,
): ResolvedHourlyRate | null {
  if (matchedGeofence) {
    const geofenceRule = findRule(config.rules, matchedGeofence.id, slot, isDc);
    if (geofenceRule) {
      return { rate: geofenceRule.rate, label: geofenceRule.label?.trim() || '时段' };
    }
    if (matchedGeofence.costPerUnit !== null) {
      return { rate: matchedGeofence.costPerUnit, label: '围栏固定' };
    }
  }
  const globalRule = findRule(config.rules, null, slot, isDc);
  if (globalRule) {
    return { rate: globalRule.rate, label: globalRule.label?.trim() || '时段' };
  }
  if (config.defaultRate !== null) {
    return { rate: config.defaultRate, label: '默认电价' };
  }
  return null;
}

export interface ComputeTouCostInput {
  samples: readonly TouSamplePoint[];
  position: TouGeoPoint | null;
  config: TouPricingConfig;
}

/**
 * 计算一次充电过程的应用 TOU 费用。
 * 任一有电量的时段无法定价 → 返回 null（不给出部分汇总）；命中围栏时加收一次 session_fee。
 */
export function computeTouCostForBuckets(
  input: ComputeTouCostForBucketsInput,
): TouCostResult | null {
  const rawBuckets = input.buckets.filter((bucket) => bucket.energyKwh > 1e-9);
  if (rawBuckets.length === 0) return null;

  const rawTotal = rawBuckets.reduce((sum, bucket) => sum + bucket.energyKwh, 0);
  if (rawTotal <= 1e-9) return null;

  const expected = input.expectedEnergyKwh ?? null;
  const scale = expected !== null && expected > 1e-9 ? expected / rawTotal : 1;
  const buckets =
    scale === 1
      ? rawBuckets
      : rawBuckets.map((bucket) => ({ ...bucket, energyKwh: bucket.energyKwh * scale }));

  const matchedGeofence = matchGeofence(input.position, input.config.geofences);

  const segments = new Map<string, { energyKwh: number; costYuan: number }>();
  let energyCost = 0;
  for (const bucket of buckets) {
    const resolved = resolveHourlyRate(bucket, input.isDc, matchedGeofence, input.config);
    if (!resolved) return null;
    const cost = bucket.energyKwh * resolved.rate;
    energyCost += cost;
    const segment = segments.get(resolved.label);
    if (segment) {
      segment.energyKwh += bucket.energyKwh;
      segment.costYuan += cost;
    } else {
      segments.set(resolved.label, { energyKwh: bucket.energyKwh, costYuan: cost });
    }
  }

  const sessionFeeYuan = matchedGeofence?.sessionFee ?? 0;
  const breakdown: TouBreakdownSegment[] = [...segments.entries()]
    .map(([label, segment]) => ({
      label,
      energyKwh: roundTo(segment.energyKwh, 2),
      costYuan: roundTo(segment.costYuan, 2),
      averageRate:
        segment.energyKwh > 1e-9 ? roundTo(segment.costYuan / segment.energyKwh, 4) : null,
    }))
    .sort((a, b) => b.energyKwh - a.energyKwh || a.label.localeCompare(b.label));

  return {
    amountYuan: roundTo(energyCost + sessionFeeYuan, 2),
    breakdown,
    sessionFeeYuan: roundTo(sessionFeeYuan, 2),
    matchedGeofenceId: matchedGeofence?.id ?? null,
  };
}

/** 由原始采样计算（纯函数路径；生产环境服务层使用 SQL 聚合桶 + computeTouCostForBuckets） */
export function computeTouCostForProcess(input: ComputeTouCostInput): TouCostResult | null {
  return computeTouCostForBuckets({
    buckets: bucketEnergyByHourSlot(input.samples),
    isDc: input.samples.some((sample) => sample.isDc === true),
    position: input.position,
    config: input.config,
  });
}

/** 两个小时区间是否重叠（半开区间 [start, end)） */
export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}
