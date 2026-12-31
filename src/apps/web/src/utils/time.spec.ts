import { describe, expect, it } from 'vitest';
import {
  formatClock,
  formatDayLabel,
  formatShortRange,
  lastDaysRangeIso,
  localDateKey,
  todayRangeIso,
} from './time';

describe('Asia/Shanghai time display helpers', () => {
  it('converts UTC ISO to Shanghai local date/time', () => {
    expect(formatClock('2026-12-30T02:52:13Z')).toBe('10:52');
    expect(localDateKey('2026-12-29T23:38:11Z')).toBe('2026-12-30');
    expect(formatDayLabel('2026-12-29T23:38:11Z')).toBe('12 月 30 日');
  });

  it('groups same-day ranges and renders cross-midnight ranges', () => {
    expect(formatShortRange('2026-12-20T10:41:49Z', '2026-12-20T11:38:37Z')).toBe(
      '12/20 18:41 – 19:38',
    );
    expect(formatShortRange('2026-12-29T23:38:11Z', '2026-12-29T23:59:00Z')).toBe(
      '12/30 07:38 – 07:59',
    );
    expect(formatShortRange('2026-12-29T16:45:00Z', null)).toBe('12/30 00:45 起');
  });

  it('produces UTC ISO ranges with exact day spans', () => {
    const day = todayRangeIso();
    expect(new Date(day.to).getTime() - new Date(day.from).getTime()).toBe(24 * 60 * 60 * 1000);
    expect(day.from.endsWith('Z')).toBe(true);

    const week = lastDaysRangeIso(7);
    expect(new Date(week.to).getTime() - new Date(week.from).getTime()).toBe(
      7 * 24 * 60 * 60 * 1000,
    );
  });
});
