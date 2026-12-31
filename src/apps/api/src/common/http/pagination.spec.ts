import { describe, expect, it } from 'vitest';
import { AppError } from '../errors/index.js';
import { parsePagination, parseSort, timeRangeQuerySchema, toTimeRange } from './pagination.js';

describe('pagination helpers', () => {
  it('calculates offset from page and pageSize', () => {
    expect(parsePagination({ page: 3, pageSize: 20 })).toEqual({
      page: 3,
      pageSize: 20,
      offset: 40,
    });
  });

  it('parses sort and rejects malformed values', () => {
    expect(parseSort('distance:desc')).toEqual({ field: 'distance', direction: 'desc' });
    expect(parseSort('distance')).toBeNull();
    expect(parseSort('distance:sideways')).toBeNull();
    expect(parseSort(undefined)).toBeNull();
  });
});

describe('timeRangeQuerySchema', () => {
  it('requires ISO 8601 with timezone', () => {
    expect(
      timeRangeQuerySchema.safeParse({ from: '2026-12-17T00:00:00Z', to: '2026-12-18T00:00:00Z' })
        .success,
    ).toBe(true);
    expect(
      timeRangeQuerySchema.safeParse({
        from: '2026-12-17T00:00:00+08:00',
        to: '2026-12-18T00:00:00+08:00',
      }).success,
    ).toBe(true);
    expect(
      timeRangeQuerySchema.safeParse({ from: '2026-12-17 00:00:00', to: '2026-12-18 00:00:00' })
        .success,
    ).toBe(false);
  });

  it('rejects from > to with INVALID_RANGE', () => {
    try {
      toTimeRange({ from: '2026-12-18T00:00:00Z', to: '2026-12-17T00:00:00Z' });
      throw new Error('预期抛出 INVALID_RANGE');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('INVALID_RANGE');
      expect((error as AppError).httpStatus).toBe(400);
    }

    const range = toTimeRange({ from: '2026-12-17T00:00:00Z', to: '2026-12-18T00:00:00Z' });
    expect(range.from.getTime()).toBeLessThan(range.to.getTime());
  });
});
