import { describe, expect, it } from 'vitest';
import {
  computeChargingAvgPower,
  computeChargingHabitScore,
  computeChargingLossRate,
  computeChargingPeakPower,
} from './metric.charging.js';

describe('charging metrics', () => {
  it('computeChargingLossRate', () => {
    expect(computeChargingLossRate({ addedKwh: 52.74, usedKwh: 56.05 })).toBe(5.9);
    expect(computeChargingLossRate({ addedKwh: 10, usedKwh: null })).toBeNull();
    expect(computeChargingLossRate({ addedKwh: null, usedKwh: 10 })).toBeNull();
    expect(computeChargingLossRate({ addedKwh: 10, usedKwh: 0 })).toBeNull();
  });

  it('computeChargingAvgPower', () => {
    expect(computeChargingAvgPower({ addedKwh: 52.74, durationMin: 57 })).toBe(55.5);
    expect(computeChargingAvgPower({ addedKwh: 6.36, durationMin: 62 })).toBe(6.2);
    expect(computeChargingAvgPower({ addedKwh: 10, durationMin: null })).toBeNull();
    expect(computeChargingAvgPower({ addedKwh: 10, durationMin: 0 })).toBeNull();
  });

  it('computeChargingHabitScore deducts low-SOC and DC ratios, clamps to 0..100', () => {
    // 4 次完成：低电量 1 次(25%×40=10)，直流 1 次(25%×20=5) → 85
    expect(computeChargingHabitScore({ completedCharges: 4, dcCount: 1, lowSocCount: 1 })).toEqual({
      value: 85,
      lowSocRatioPct: 25,
      dcRatioPct: 25,
    });
    // 全部低电量 + 全部直流 → 100 − 40 − 20 = 40
    expect(
      computeChargingHabitScore({ completedCharges: 2, dcCount: 2, lowSocCount: 2 }).value,
    ).toBe(40);
    // 无已完成充电 → null（不伪造 100 分）
    expect(computeChargingHabitScore({ completedCharges: 0, dcCount: 0, lowSocCount: 0 })).toEqual({
      value: null,
      lowSocRatioPct: null,
      dcRatioPct: null,
    });
    // 计数超出总数时比例上限 100%
    expect(
      computeChargingHabitScore({ completedCharges: 1, dcCount: 5, lowSocCount: 5 }).value,
    ).toBe(40);
  });

  it('computeChargingPeakPower', () => {
    expect(computeChargingPeakPower([0, 96, 177, 158, null])).toBe(177);
    expect(computeChargingPeakPower([])).toBeNull();
    expect(computeChargingPeakPower([null, null])).toBeNull();
  });
});
