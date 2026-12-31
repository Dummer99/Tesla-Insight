import { CAPACITY_MIN_SOC_DELTA } from '@tesla-insight/shared';
import { roundTo } from '../../common/utils/index.js';

/** 电池健康度 battery.soh：满充额定续航 / 标称额定续航 × 100（%，1 位） */
export interface BatterySohInput {
  ratedRangeKm: number | null;
  nominalRangeKm: number | null;
}

export function computeBatterySoh(input: BatterySohInput): number | null {
  const { ratedRangeKm, nominalRangeKm } = input;
  if (ratedRangeKm === null || nominalRangeKm === null) return null;
  if (ratedRangeKm <= 0 || nominalRangeKm <= 0) return null;
  return roundTo((ratedRangeKm / nominalRangeKm) * 100, 1);
}

/** 可用容量估算 battery.capacity_est：ΔkWh / ΔSOC% × 100（kWh，1 位）；仅取 ΔSOC ≥ 30% 的样本 */
export interface CapacityEstInput {
  addedKwh: number | null;
  deltaSocPct: number | null;
}

export function computeCapacityEst(input: CapacityEstInput): number | null {
  const { addedKwh, deltaSocPct } = input;
  if (addedKwh === null || deltaSocPct === null) return null;
  if (addedKwh <= 0 || deltaSocPct < CAPACITY_MIN_SOC_DELTA) return null;
  return roundTo((addedKwh / deltaSocPct) * 100, 1);
}

/** 续航达成率 battery.range_achievement：Σ实际里程 / Σ表显续航下降（比值，2 位） */
export interface RangeAchievementInput {
  actualKm: number;
  ratedDropKm: number;
  tripsUsed: number;
  tripsExcluded: number;
}

export interface RangeAchievementResult extends RangeAchievementInput {
  value: number | null;
}

export function computeRangeAchievement(input: RangeAchievementInput): RangeAchievementResult {
  const value =
    input.ratedDropKm > 0 && input.actualKm > 0
      ? roundTo(input.actualKm / input.ratedDropKm, 2)
      : null;
  return {
    actualKm: roundTo(input.actualKm, 1),
    ratedDropKm: roundTo(input.ratedDropKm, 1),
    tripsUsed: input.tripsUsed,
    tripsExcluded: input.tripsExcluded,
    value,
  };
}
