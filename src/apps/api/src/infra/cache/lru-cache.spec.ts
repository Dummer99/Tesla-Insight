import { describe, expect, it } from 'vitest';
import { buildCacheKey, TtlLruCache } from './index.js';

describe('TtlLruCache', () => {
  it('expires entries after ttl', () => {
    let now = 1_000;
    const cache = new TtlLruCache<string, number>({
      maxEntries: 10,
      defaultTtlMs: 100,
      now: () => now,
    });
    cache.set('a', 1);
    expect(cache.get('a')).toBe(1);
    now += 99;
    expect(cache.get('a')).toBe(1);
    now += 2;
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('evicts least recently used entries when full', () => {
    const cache = new TtlLruCache<string, number>({
      maxEntries: 2,
      defaultTtlMs: 1_000,
      now: () => 0,
    });
    cache.set('a', 1);
    cache.set('b', 2);
    expect(cache.get('a')).toBe(1); // 刷新 a 的最近使用顺序
    cache.set('c', 3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });

  it('supports per-entry ttl and parameter validation', () => {
    let now = 0;
    const cache = new TtlLruCache<string, string>({
      maxEntries: 5,
      defaultTtlMs: 100,
      now: () => now,
    });
    cache.set('short', 'x', 10);
    cache.set('long', 'y', 1_000);
    now = 20;
    expect(cache.get('short')).toBeUndefined();
    expect(cache.get('long')).toBe('y');
    expect(() => new TtlLruCache({ maxEntries: 0, defaultTtlMs: 1 })).toThrow(RangeError);
    expect(() => cache.set('bad', 'z', 0)).toThrow(RangeError);
  });
});

describe('buildCacheKey', () => {
  it('follows insight:{module}:{entity}:{carId}:{...}', () => {
    expect(buildCacheKey('status', 'car', 1)).toBe('insight:status:car:1');
    expect(buildCacheKey('drive', 'detail', 1, 42, 'track')).toBe(
      'insight:drive:detail:1:42:track',
    );
  });
});
