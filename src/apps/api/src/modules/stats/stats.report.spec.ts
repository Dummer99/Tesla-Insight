import { describe, expect, it } from 'vitest';
import { getPreviousPeriodRange, getShanghaiPeriodRange } from '../../common/utils/index.js';
import { percentChange } from './stats.report.js';
import { buildChargesCsv, buildDrivesCsv, csvEscape, toCsv } from './stats.export.js';

describe('percentChange', () => {
  it('computes rounded percent change with guards', () => {
    expect(percentChange(110, 100)).toBe(10);
    expect(percentChange(90, 100)).toBe(-10);
    expect(percentChange(105.3, 100)).toBe(5.3);
    expect(percentChange(5, 0)).toBeNull();
    expect(percentChange(0, 0)).toBe(0);
    expect(percentChange(null, 10)).toBeNull();
  });
});

describe('period ranges', () => {
  it('builds week (Mon-Sun) and month ranges in Asia/Shanghai', () => {
    const week = getShanghaiPeriodRange('week', '2026-12-30');
    expect(week.fromDate).toBe('2026-12-28');
    expect(week.toDate).toBe('2027-01-04');
    expect(week.start.toISOString()).toBe('2026-12-27T16:00:00.000Z');
    expect(week.end.toISOString()).toBe('2027-01-03T16:00:00.000Z');
    const prevWeek = getPreviousPeriodRange(week);
    expect(prevWeek.fromDate).toBe('2026-12-21');

    const month = getShanghaiPeriodRange('month', '2026-12-30');
    expect(month.key).toBe('2026-12');
    expect(month.fromDate).toBe('2026-12-01');
    expect(month.toDate).toBe('2027-01-01');
    expect(month.label).toBe('2026 年 12 月');
    const prevMonth = getPreviousPeriodRange(month);
    expect(prevMonth.key).toBe('2026-11');
  });

  it('truncates previous period to elapsed length while current period is in progress', () => {
    const week = getShanghaiPeriodRange('week', '2026-12-30');
    const now = new Date('2026-12-31T05:00:00.000Z'); // 上海 12-31 13:00，本周已过 4 天 5 小时
    const prev = getPreviousPeriodRange(week, now);
    expect(prev.fromDate).toBe('2026-12-21');
    expect(prev.end.getTime()).toBe(prev.start.getTime() + (now.getTime() - week.start.getTime()));
    expect(prev.label).toBe('2026-12-21 ~ 2026-12-24');
    // 历史周期（已结束）仍对比完整上一周期
    const pastWeek = getShanghaiPeriodRange('week', '2026-12-20');
    const fullPrev = getPreviousPeriodRange(pastWeek, now);
    expect(fullPrev.fromDate).toBe('2026-12-07');
    expect(fullPrev.toDate).toBe('2026-12-14');
    expect(fullPrev.end.getTime()).toBe(fullPrev.start.getTime() + 7 * 86400000);
  });
});

describe('csv export builders', () => {
  it('escapes commas, quotes and newlines', () => {
    expect(csvEscape('plain')).toBe('plain');
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    expect(csvEscape(null)).toBe('');
    expect(
      toCsv(
        ['a', 'b'],
        [
          [1, 'x,y'],
          [null, 'z'],
        ],
      ),
    ).toBe('a,b\r\n1,"x,y"\r\n,z');
  });

  it('builds drives CSV with header and mapped columns', () => {
    const csv = buildDrivesCsv([
      {
        id: 1,
        carId: 1,
        startDate: '2026-12-30T00:28:56.000Z',
        endDate: '2026-12-30T00:42:00.000Z',
        distanceKm: 4.3,
        durationMin: 14,
        speedMaxKmh: 77,
        powerMaxKw: 84,
        powerMinKw: -30,
        startKm: 19835.7,
        endKm: 19840,
        startAddress: '示范路',
        endAddress: '示例东街',
        ascentM: 22,
        descentM: 18,
        energyKwh: 0.71,
        consumptionWhKm: 165,
      },
    ]);
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('距离(km)');
    expect(lines[1]).toContain('2026-12-30T00:28:56.000Z');
    expect(lines[1]).toContain('示范路');
  });

  it('builds charges CSV including cost source', () => {
    const csv = buildChargesCsv([
      {
        id: 1,
        carId: 1,
        startDate: '2026-12-20T10:41:49.000Z',
        endDate: '2026-12-20T11:38:37.000Z',
        isOngoing: false,
        chargeType: 'dc',
        energyAddedKwh: 52.74,
        energyUsedKwh: 56.03,
        durationMin: 57,
        startBatteryLevel: 15,
        endBatteryLevel: 100,
        peakPowerKw: 177,
        avgPowerKw: 55.5,
        lossRatePct: 5.9,
        addressLabel: '会展大道',
        cost: { amountYuan: 35.6, source: 'override', reason: null },
      },
    ]);
    const lines = csv.split('\r\n');
    expect(lines[0]).toContain('费用来源');
    expect(lines[1]).toContain('35.6');
    expect(lines[1]).toContain('override');
    expect(lines[1]).toContain('dc');
  });
});
