import { CHARGING_HABIT_SCORE_WEIGHTS, HABIT_LOW_SOC_PCT } from '@tesla-insight/shared';
import { roundTo } from '../../common/utils/index.js';
import type { ChargingAvgPowerInput, ChargingLossInput } from './metric.types.js';

/** 充电损耗率 charging.loss_rate：(used − added) / used × 100（%，1 位）；used 为空返回 null */
export function computeChargingLossRate(input: ChargingLossInput): number | null {
  const { addedKwh, usedKwh } = input;
  if (addedKwh === null || usedKwh === null || usedKwh <= 0) return null;
  return roundTo(((usedKwh - addedKwh) / usedKwh) * 100, 1);
}

/** 平均充电功率 charging.avg_power：charge_energy_added / (duration_min / 60)（kW，1 位） */
export function computeChargingAvgPower(input: ChargingAvgPowerInput): number | null {
  const { addedKwh, durationMin } = input;
  if (addedKwh === null || durationMin === null || durationMin <= 0) return null;
  return roundTo(addedKwh / (durationMin / 60), 1);
}

/** 峰值充电功率 charging.peak_power：max(charger_power)（kW，整数） */
export function computeChargingPeakPower(powers: readonly (number | null)[]): number | null {
  let peak: number | null = null;
  for (const power of powers) {
    if (power === null) continue;
    if (peak === null || power > peak) peak = power;
  }
  return peak === null ? null : Math.round(peak);
}

/** 充电习惯评分 charging.habit_score 输入（均为已完成充电的计数） */
export interface ChargingHabitScoreInput {
  completedCharges: number;
  /** 直流快充次数（含快充采样） */
  dcCount: number;
  /** 起始 SOC < HABIT_LOW_SOC_PCT 的次数 */
  lowSocCount: number;
}

export interface ChargingHabitScoreResult {
  value: number | null;
  lowSocRatioPct: number | null;
  dcRatioPct: number | null;
}

/**
 * 充电习惯评分 charging.habit_score：
 * 100 − 低电量(<20%)充电占比×40 − 直流快充占比×20，下限 0（四舍五入取整）。
 * 无已完成充电时返回 null（不伪造 100 分）。
 */
export function computeChargingHabitScore(
  input: ChargingHabitScoreInput,
): ChargingHabitScoreResult {
  const total = input.completedCharges;
  if (!Number.isFinite(total) || total <= 0) {
    return { value: null, lowSocRatioPct: null, dcRatioPct: null };
  }
  const lowRatio = Math.min(1, Math.max(0, input.lowSocCount / total));
  const dcRatio = Math.min(1, Math.max(0, input.dcCount / total));
  const raw =
    100 -
    lowRatio * CHARGING_HABIT_SCORE_WEIGHTS.lowSocRatio -
    dcRatio * CHARGING_HABIT_SCORE_WEIGHTS.dcRatio;
  return {
    value: Math.max(0, Math.min(100, Math.round(raw))),
    lowSocRatioPct: roundTo(lowRatio * 100, 1),
    dcRatioPct: roundTo(dcRatio * 100, 1),
  };
}

/** 低电量阈值（供 UI 文案引用，唯一来源 shared thresholds） */
export const HABIT_LOW_SOC_THRESHOLD_PCT = HABIT_LOW_SOC_PCT;
