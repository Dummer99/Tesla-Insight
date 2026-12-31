import { describe, expect, it } from 'vitest';
import {
  computeDrivingScore,
  computeIdleRatio,
  computeOverspeedRatio,
  detectDrivingEvents,
  GRAVITY_MPS2,
} from './metric.driving.js';

describe('detectDrivingEvents', () => {
  it('detects hard accel and hard brake only after 2 consecutive samples (median smoothed)', () => {
    // 1s 间隔，线性拉升 0→20→40→60 与回落 60→40→20→0：
    // 3 点中值平滑后每个 1s 区间变化 20 km/h = 5.56 m/s² ≈ 0.57g，连续 2 个采样确认 → 各 1 次事件
    const result = detectDrivingEvents([
      { timeSec: 0, speedKmh: 0 },
      { timeSec: 1, speedKmh: 20 },
      { timeSec: 2, speedKmh: 40 },
      { timeSec: 3, speedKmh: 60 },
      { timeSec: 4, speedKmh: 60 },
      { timeSec: 5, speedKmh: 60 },
      { timeSec: 6, speedKmh: 60 },
      { timeSec: 7, speedKmh: 40 },
      { timeSec: 8, speedKmh: 20 },
      { timeSec: 9, speedKmh: 0 },
    ]);
    expect(result.hardAccelCount).toBe(1);
    expect(result.hardBrakeCount).toBe(1);
    expect(result.events.map((event) => event.kind)).toEqual(['accel', 'brake']);
    expect(result.events[0]?.timeSec).toBe(3);
    expect(result.events[1]?.timeSec).toBe(8);
    expect(result.events[0]?.accelG).toBeGreaterThan(0.3);
    expect(result.events[1]?.accelG).toBeLessThan(-0.35);
    expect(result.movingSec).toBe(9);
    expect(result.idleSec).toBe(1);
  });

  it('ignores a single-sample GPS speed spike after median smoothing', () => {
    const result = detectDrivingEvents([
      { timeSec: 0, speedKmh: 30 },
      { timeSec: 1, speedKmh: 30 },
      { timeSec: 2, speedKmh: 90 },
      { timeSec: 3, speedKmh: 30 },
      { timeSec: 4, speedKmh: 30 },
      { timeSec: 5, speedKmh: 30 },
    ]);
    expect(result.hardAccelCount).toBe(0);
    expect(result.hardBrakeCount).toBe(0);
  });

  it('does not count an isolated single-sample acceleration direction change', () => {
    // 中值平滑后仅一次阶跃（0→70），不存在 2 个连续同向超阈值区间
    const result = detectDrivingEvents([
      { timeSec: 0, speedKmh: 0 },
      { timeSec: 1, speedKmh: 0 },
      { timeSec: 2, speedKmh: 70 },
      { timeSec: 3, speedKmh: 70 },
      { timeSec: 4, speedKmh: 70 },
    ]);
    expect(result.hardAccelCount).toBe(0);
    expect(result.hardBrakeCount).toBe(0);
  });

  it('ignores intervals longer than 10 seconds and null speeds', () => {
    const result = detectDrivingEvents([
      { timeSec: 0, speedKmh: 0 },
      { timeSec: 11, speedKmh: 100 }, // 间隔 11s → 剔除
      { timeSec: 12, speedKmh: null },
      { timeSec: 13, speedKmh: 60 },
    ]);
    expect(result.hardAccelCount).toBe(0);
    expect(result.hardBrakeCount).toBe(0);
    expect(result.movingSec).toBe(1); // 仅 12→13 有效
  });

  it('tracks overspeed seconds above 120 km/h', () => {
    const result = detectDrivingEvents([
      { timeSec: 0, speedKmh: 120 },
      { timeSec: 5, speedKmh: 130 },
      { timeSec: 10, speedKmh: 100 },
    ]);
    expect(result.overspeedSec).toBe(5);
    expect(computeOverspeedRatio(result.overspeedSec, result.movingSec)).toBe(50);
    expect(computeIdleRatio(result.idleSec, result.movingSec)).toBe(0);
  });

  it('returns null ratios when no moving time', () => {
    expect(computeOverspeedRatio(0, 0)).toBeNull();
    expect(computeIdleRatio(0, 0)).toBeNull();
  });
});

describe('computeDrivingScore', () => {
  it('follows appendix formula and clamps at 0', () => {
    // 100 - (2×2 + 1×3 + 0.1×50 + 0.2×20) = 100 - (4+3+5+4) = 84
    expect(
      computeDrivingScore({
        hardAccelCount: 2,
        hardBrakeCount: 1,
        overspeedRatioPct: 10,
        idleRatioPct: 20,
      }),
    ).toBe(84);
    expect(
      computeDrivingScore({
        hardAccelCount: 30,
        hardBrakeCount: 20,
        overspeedRatioPct: 100,
        idleRatioPct: 100,
      }),
    ).toBe(0);
    expect(
      computeDrivingScore({
        hardAccelCount: 0,
        hardBrakeCount: 0,
        overspeedRatioPct: 0,
        idleRatioPct: 0,
      }),
    ).toBe(100);
  });

  it('uses shared gravity constant consistent with threshold g-units', () => {
    expect(GRAVITY_MPS2).toBeCloseTo(9.80665, 5);
  });
});
