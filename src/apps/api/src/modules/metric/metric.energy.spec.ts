import { describe, expect, it } from 'vitest';
import {
  computeEnergyClimateShare,
  computeEnergyConsumption,
  computeEnergyDisplay,
  computeEnergyRegenRatio,
  computeEnergyTripKwh,
  integratePower,
} from './metric.energy.js';

describe('integratePower', () => {
  it('integrates with trapezoid rule, discharge positive and regen negative', () => {
    // 符号约定（实测库数据，ADR-0001）：放电为正、回收为负
    // 每 60s 一段：+10 → +10 → +20 → +20 → -20 → -20
    // 区间均功率：+10, +15, +20, 0, -20 kW → 放电 (10+15+20)/60 kWh，回收 20/60 kWh
    const integration = integratePower([
      { timeSec: 0, powerKw: 10 },
      { timeSec: 60, powerKw: 10 },
      { timeSec: 120, powerKw: 20 },
      { timeSec: 180, powerKw: 20 },
      { timeSec: 240, powerKw: -20 },
      { timeSec: 300, powerKw: -20 },
    ]);
    expect(integration.intervalCount).toBe(5);
    expect(integration.dischargeKwh).toBeCloseTo(45 / 60, 5);
    expect(integration.regenKwh).toBeCloseTo(20 / 60, 5);
    expect(integration.netKwhSigned).toBeCloseTo(25 / 60, 5);
  });

  it('skips gaps longer than 60 seconds and all-null intervals', () => {
    const integration = integratePower([
      { timeSec: 0, powerKw: 10 },
      { timeSec: 61, powerKw: 10 }, // 间隔 61s → 剔除
      { timeSec: 131, powerKw: null }, // 间隔 70s → 剔除
      { timeSec: 191, powerKw: null }, // 两侧均为空 → 剔除
      { timeSec: 251, powerKw: 10 }, // 单侧为空用另一侧替代 → 计入
      { timeSec: 311, powerKw: 10 }, // 计入
    ]);
    expect(integration.intervalCount).toBe(2);
    expect(integration.dischargeKwh).toBeCloseTo(20 / 60, 5);
  });

  it('tracks climate energy when either endpoint of the interval is climate-on', () => {
    const integration = integratePower([
      { timeSec: 0, powerKw: 10, isClimateOn: true },
      { timeSec: 60, powerKw: 10, isClimateOn: true },
      { timeSec: 120, powerKw: 10, isClimateOn: false },
      { timeSec: 180, powerKw: 10, isClimateOn: false },
      { timeSec: 240, powerKw: 10, isClimateOn: false },
    ]);
    // 区间 0-60、60-120 计入空调（后一区间起点为开启态）
    expect(integration.dischargeKwh).toBeCloseTo(40 / 60, 5);
    expect(integration.climateKwh).toBeCloseTo(20 / 60, 5);
  });

  it('splits discharge into driving / parking climate / heater / other parking (ADR-0016)', () => {
    const integration = integratePower([
      // 每类工况用 >60s 间隔隔离，避免跨类过渡区间干扰
      { timeSec: 0, powerKw: 20, speedKmh: 40 },
      { timeSec: 60, powerKw: 20, speedKmh: 50 }, // 行驶 20kW×1min
      { timeSec: 300, powerKw: 12, speedKmh: 0, isClimateOn: true },
      { timeSec: 360, powerKw: 12, speedKmh: 0, isClimateOn: true }, // 驻车空调
      { timeSec: 600, powerKw: 4, speedKmh: 0, batteryHeaterOn: true },
      { timeSec: 660, powerKw: 4, speedKmh: 0, batteryHeaterOn: true }, // 电池加热
      { timeSec: 900, powerKw: 2, speedKmh: 0 },
      { timeSec: 960, powerKw: 2, speedKmh: 0 }, // 其他驻车
      { timeSec: 1200, powerKw: -10, speedKmh: 30 },
      { timeSec: 1260, powerKw: -10, speedKmh: 20 }, // 回收
    ]);
    expect(integration.dischargeKwh).toBeCloseTo((20 + 12 + 4 + 2) / 60, 5);
    expect(integration.drivingKwh).toBeCloseTo(20 / 60, 5);
    expect(integration.parkingClimateKwh).toBeCloseTo(12 / 60, 5);
    expect(integration.heaterKwh).toBeCloseTo(4 / 60, 5);
    expect(integration.otherParkingKwh).toBeCloseTo(2 / 60, 5);
    expect(integration.regenKwh).toBeCloseTo(10 / 60, 5);
  });
});

describe('energy display metrics', () => {
  // 3 个 60s 区间 @ +15kW = 0.75 kWh，全部处于空调开启态
  const integration = integratePower([
    { timeSec: 0, powerKw: 15, isClimateOn: true },
    { timeSec: 60, powerKw: 15, isClimateOn: true },
    { timeSec: 120, powerKw: 15, isClimateOn: true },
    { timeSec: 180, powerKw: 15, isClimateOn: false },
  ]);

  it('computeEnergyDisplay returns Wh/km for net consumption', () => {
    // 0.75 kWh / 5 km → 150 Wh/km
    expect(computeEnergyDisplay(integration, 5)).toBe(150);
    expect(computeEnergyDisplay(integration, 0.05)).toBeNull();
    expect(computeEnergyDisplay(integration, null)).toBeNull();
  });

  it('computeEnergyRegenRatio and climate share', () => {
    expect(computeEnergyRegenRatio(integration)).toBe(0);
    expect(computeEnergyClimateShare(integration)).toBe(100);
    expect(computeEnergyClimateShare(integratePower([]))).toBeNull();
    expect(computeEnergyRegenRatio(integratePower([]))).toBeNull();
    expect(computeEnergyDisplay(integratePower([]), 10)).toBeNull();
  });

  it('regen ratio counts negative power intervals', () => {
    // +15kW 60s 放电 0.25kWh；-15kW 60s 回收 0.25kWh（中间过渡区间均功率为 0）→ 回收占比 100%
    const mixed = integratePower([
      { timeSec: 0, powerKw: 15 },
      { timeSec: 60, powerKw: 15 },
      { timeSec: 120, powerKw: -15 },
      { timeSec: 180, powerKw: -15 },
    ]);
    expect(mixed.dischargeKwh).toBeCloseTo(15 / 60, 5);
    expect(mixed.regenKwh).toBeCloseTo(15 / 60, 5);
    expect(computeEnergyRegenRatio(mixed)).toBe(100);
    expect(mixed.netKwhSigned).toBeCloseTo(0, 5);
  });

  it('computeEnergyConsumption returns null below min trip distance', () => {
    expect(computeEnergyConsumption({ totalKwh: 100.41, totalKm: 587.6 })).toBe(170.9);
    expect(computeEnergyConsumption({ totalKwh: 1, totalKm: 0.05 })).toBeNull();
  });

  it('computeEnergyTripKwh follows appendix formula and guards', () => {
    expect(computeEnergyTripKwh({ startUsablePct: 93, endUsablePct: 90, usableKwh: 58 })).toBe(
      1.74,
    );
    expect(
      computeEnergyTripKwh({ startUsablePct: null, endUsablePct: 90, usableKwh: 58 }),
    ).toBeNull();
    expect(
      computeEnergyTripKwh({ startUsablePct: 90, endUsablePct: 93, usableKwh: 58 }),
    ).toBeNull();
    expect(
      computeEnergyTripKwh({ startUsablePct: 93, endUsablePct: 90, usableKwh: null }),
    ).toBeNull();
  });
});
