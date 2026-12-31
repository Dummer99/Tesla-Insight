import { describe, expect, it } from 'vitest';
import { getNextPeriodRange, getPreviousPeriodRange, getShanghaiPeriodRange } from './time.js';

describe('getShanghaiPeriodRange year', () => {
  it('builds a full calendar year in Asia/Shanghai', () => {
    const range = getShanghaiPeriodRange('year', '2026-12-31');
    expect(range.kind).toBe('year');
    expect(range.key).toBe('2026');
    expect(range.label).toBe('2026 年');
    expect(range.fromDate).toBe('2026-01-01');
    expect(range.toDate).toBe('2027-01-01');
    expect(range.start.toISOString()).toBe('2025-12-31T16:00:00.000Z');
    expect(range.end.toISOString()).toBe('2026-12-31T16:00:00.000Z');
  });

  it('previous / next year ranges step correctly', () => {
    const range = getShanghaiPeriodRange('year', '2026-06-15');
    const prev = getPreviousPeriodRange(range);
    expect(prev.kind).toBe('year');
    expect(prev.key).toBe('2025');
    const next = getNextPeriodRange(range);
    expect(next.kind).toBe('year');
    expect(next.key).toBe('2027');
  });
});
