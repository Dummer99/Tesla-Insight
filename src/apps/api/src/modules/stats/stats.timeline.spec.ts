import { describe, expect, it } from 'vitest';
import { buildDayTimeline } from './stats.timeline.js';

const DAY_START = new Date('2026-12-30T00:00:00+08:00').getTime();
const DAY_END = DAY_START + 24 * 60 * 60 * 1000;
const minute = (value: number): number => value * 60_000;

describe('buildDayTimeline', () => {
  it('fills the whole day with offline fallback when no segments', () => {
    expect(buildDayTimeline(DAY_START, DAY_END, [])).toEqual([
      { kind: 'offline', startMinute: 0, endMinute: 1440 },
    ]);
  });

  it('gives drive priority over state and charge at overlaps', () => {
    const timeline = buildDayTimeline(DAY_START, DAY_END, [
      { kind: 'offline', startMs: DAY_START, endMs: DAY_END },
      { kind: 'online', startMs: DAY_START + minute(600), endMs: DAY_START + minute(900) },
      { kind: 'drive', startMs: DAY_START + minute(610), endMs: DAY_START + minute(640) },
      { kind: 'charge', startMs: DAY_START + minute(700), endMs: DAY_START + minute(760) },
    ]);

    expect(timeline).toEqual([
      { kind: 'offline', startMinute: 0, endMinute: 600 },
      { kind: 'online', startMinute: 600, endMinute: 610 },
      { kind: 'drive', startMinute: 610, endMinute: 640 },
      { kind: 'online', startMinute: 640, endMinute: 700 },
      { kind: 'charge', startMinute: 700, endMinute: 760 },
      { kind: 'online', startMinute: 760, endMinute: 900 },
      { kind: 'offline', startMinute: 900, endMinute: 1440 },
    ]);
  });

  it('clips segments crossing day boundaries and merges adjacent same-kind pieces', () => {
    const timeline = buildDayTimeline(DAY_START, DAY_END, [
      { kind: 'asleep', startMs: DAY_START - minute(120), endMs: DAY_START + minute(60) },
      { kind: 'online', startMs: DAY_START + minute(30), endMs: DAY_END + minute(90) },
    ]);
    expect(timeline).toEqual([
      { kind: 'asleep', startMinute: 0, endMinute: 30 },
      { kind: 'online', startMinute: 30, endMinute: 1440 },
    ]);
  });
});
