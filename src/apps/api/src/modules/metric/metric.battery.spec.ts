import { describe, expect, it } from 'vitest';
import {
  computeBatterySoh,
  computeCapacityEst,
  computeRangeAchievement,
} from './metric.battery.js';

describe('battery metrics', () => {
  it('computeBatterySoh divides rated range by nominal range', () => {
    expect(computeBatterySoh({ ratedRangeKm: 458.65, nominalRangeKm: 469 })).toBe(97.8);
    expect(computeBatterySoh({ ratedRangeKm: null, nominalRangeKm: 469 })).toBeNull();
    expect(computeBatterySoh({ ratedRangeKm: 458.65, nominalRangeKm: null })).toBeNull();
    expect(computeBatterySoh({ ratedRangeKm: 458.65, nominalRangeKm: 0 })).toBeNull();
  });

  it('computeCapacityEst requires delta SOC >= 30%', () => {
    // 52.74 kWh / 85% × 100 = 62.0 kWh；38.92 / 62 × 100 = 62.8
    expect(computeCapacityEst({ addedKwh: 52.74, deltaSocPct: 85 })).toBe(62.0);
    expect(computeCapacityEst({ addedKwh: 38.92, deltaSocPct: 62 })).toBe(62.8);
    expect(computeCapacityEst({ addedKwh: 6.36, deltaSocPct: 10 })).toBeNull();
    expect(computeCapacityEst({ addedKwh: null, deltaSocPct: 50 })).toBeNull();
    expect(computeCapacityEst({ addedKwh: 0, deltaSocPct: 50 })).toBeNull();
  });

  it('computeRangeAchievement returns ratio and guard for zero drop', () => {
    const ok = computeRangeAchievement({
      actualKm: 624.7,
      ratedDropKm: 853.8,
      tripsUsed: 70,
      tripsExcluded: 0,
    });
    expect(ok.value).toBe(0.73);
    expect(ok.actualKm).toBe(624.7);
    const empty = computeRangeAchievement({
      actualKm: 0,
      ratedDropKm: 0,
      tripsUsed: 0,
      tripsExcluded: 3,
    });
    expect(empty.value).toBeNull();
  });
});
