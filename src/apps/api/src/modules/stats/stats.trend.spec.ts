import { describe, expect, it } from 'vitest';
import { aggregateTrend, trendBucketKey } from './stats.trend.js';

describe('trendBucketKey', () => {
  it('maps day to itself, week to monday, month to YYYY-MM', () => {
    expect(trendBucketKey('2026-12-30', 'day')).toBe('2026-12-30');
    // 2026-12-30 是周三 → 周一 2026-12-28
    expect(trendBucketKey('2026-12-30', 'week')).toBe('2026-12-28');
    expect(trendBucketKey('2026-12-30', 'month')).toBe('2026-12');
    // 周日归属当周（周一 2026-12-28 ~ 周日 2027-01-03）
    expect(trendBucketKey('2027-01-03', 'week')).toBe('2026-12-28');
  });
});

describe('aggregateTrend', () => {
  const daily = [
    { day: '2026-12-28', km: 10, energyKwh: 1.8, avgTempC: 6 },
    { day: '2026-12-29', km: 5, energyKwh: 0.8, avgTempC: 7 },
    { day: '2026-12-30', km: 0, energyKwh: null, avgTempC: null },
    { day: '2026-12-31', km: 12.5, energyKwh: 2.5, avgTempC: 5 },
  ];

  it('keeps daily granularity and computes consumption', () => {
    const points = aggregateTrend(daily, 'day');
    expect(points).toHaveLength(4);
    expect(points[0]).toEqual({
      bucket: '2026-12-28',
      km: 10,
      energyKwh: 1.8,
      consumptionWhKm: 180,
      avgTempC: 6,
    });
    expect(points[2]).toEqual({
      bucket: '2026-12-30',
      km: 0,
      energyKwh: null,
      consumptionWhKm: null,
      avgTempC: null,
    });
  });

  it('aggregates weekly buckets by summing km/energy and averaging temperature', () => {
    const points = aggregateTrend(daily, 'week');
    expect(points).toHaveLength(1);
    expect(points[0]).toEqual({
      bucket: '2026-12-28',
      km: 27.5,
      energyKwh: 5.1,
      consumptionWhKm: 185.5, // 5.1 * 1000 / 27.5 = 185.45 → 185.5
      avgTempC: 6,
    });
  });

  it('aggregates monthly buckets and skips consumption when no energy', () => {
    const points = aggregateTrend(daily, 'month');
    expect(points).toHaveLength(1);
    expect(points[0]?.bucket).toBe('2026-12');
    expect(points[0]?.km).toBe(27.5);
    const zero = aggregateTrend(
      [{ day: '2026-12-01', km: 0, energyKwh: null, avgTempC: null }],
      'month',
    );
    expect(zero[0]).toEqual({
      bucket: '2026-12',
      km: 0,
      energyKwh: null,
      consumptionWhKm: null,
      avgTempC: null,
    });
  });
});
