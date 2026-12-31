import { describe, expect, it } from 'vitest';
import { computeCarbonSaved, computeCostPerKm, computeFuelEquivalent } from './metric.cost.js';
import { computeIdleHours, computeOnlineRate, secondsToHours } from './metric.state.js';

describe('cost & carbon metrics', () => {
  it('computeCostPerKm returns null when cost unconfigured or distance too small', () => {
    expect(computeCostPerKm({ totalCostYuan: 61.3, totalKm: 624.7 })).toBe(0.1);
    expect(computeCostPerKm({ totalCostYuan: 35.6, totalKm: 100 })).toBe(0.36);
    expect(computeCostPerKm({ totalCostYuan: null, totalKm: 100 })).toBeNull();
    expect(computeCostPerKm({ totalCostYuan: 10, totalKm: 0.05 })).toBeNull();
    expect(computeCostPerKm({ totalCostYuan: -1, totalKm: 100 })).toBeNull();
  });

  it('computeFuelEquivalent computes fuel cost and saving with defaults/override', () => {
    // 624.7 km：624.7/100 × 7.5 × 7.8 = 365.45 → 365.45；电费 61.3 → 节省 304.15
    const result = computeFuelEquivalent({ totalKm: 624.7, electricityCostYuan: 61.3 });
    expect(result.fuelCostYuan).toBe(365.45);
    expect(result.electricityCostYuan).toBe(61.3);
    expect(result.savingYuan).toBe(304.15);
    expect(result.fuelConsumptionLPer100Km).toBe(7.5);
    expect(result.fuelPriceYuanPerL).toBe(7.8);
    // 电费未配置：节省为 null（不伪造），仍给出等效油费
    const noCost = computeFuelEquivalent({ totalKm: 100, electricityCostYuan: null });
    expect(noCost.fuelCostYuan).toBe(58.5);
    expect(noCost.savingYuan).toBeNull();
    // 里程过小：油费为 null
    expect(computeFuelEquivalent({ totalKm: 0, electricityCostYuan: 10 }).fuelCostYuan).toBeNull();
    // 自定义参数
    const custom = computeFuelEquivalent({
      totalKm: 200,
      electricityCostYuan: 20,
      fuelConsumptionLPer100Km: 6,
      fuelPriceYuanPerL: 8,
    });
    expect(custom.fuelCostYuan).toBe(96);
    expect(custom.savingYuan).toBe(76);
  });

  it('computeCarbonSaved uses 0.192 kg CO2/km by default and supports custom factor', () => {
    // 624.7 km × 0.192 = 119.94 → 119.9
    expect(computeCarbonSaved({ totalKm: 624.7 })).toBe(119.9);
    expect(computeCarbonSaved({ totalKm: 100, factorKgPerKm: 0.15 })).toBe(15);
    expect(computeCarbonSaved({ totalKm: -10 })).toBe(0);
  });
});

describe('state metrics', () => {
  it('computeOnlineRate guards zero total and clamps to 0..100', () => {
    expect(computeOnlineRate({ onlineSec: 300, totalSec: 1000 })).toBe(30);
    expect(computeOnlineRate({ onlineSec: 1200, totalSec: 1000 })).toBe(100);
    expect(computeOnlineRate({ onlineSec: 0, totalSec: 0 })).toBeNull();
  });

  it('computeIdleHours / secondsToHours convert seconds to hours with 1 decimal', () => {
    expect(computeIdleHours({ offlineSec: 7200 })).toBe(2);
    expect(computeIdleHours({ offlineSec: 5400 })).toBe(1.5);
    expect(computeIdleHours({ offlineSec: 0 })).toBe(0);
    expect(secondsToHours(3660)).toBe(1);
    expect(secondsToHours(-5)).toBe(0);
  });
});
