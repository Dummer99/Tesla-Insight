import { describe, expect, it } from 'vitest';
import { CACHE_TTL_MS, buildCacheKey, cache, cached } from './index.js';

describe('cached helper', () => {
  it('caches loader result and refills on bypass', async () => {
    let calls = 0;
    const loader = async (): Promise<number> => {
      calls += 1;
      return calls;
    };
    const key = buildCacheKey('drive', 'list', 1, 'spec-cached');
    expect(await cached(key, 1_000, undefined, loader)).toBe(1);
    expect(await cached(key, 1_000, false, loader)).toBe(1);
    expect(await cached(key, 1_000, true, loader)).toBe(2);
    expect(await cached(key, 1_000, false, loader)).toBe(2);
    expect(CACHE_TTL_MS.detail).toBeGreaterThan(CACHE_TTL_MS.list);
    cache.delete(key);
  });
});

describe('cache prefix invalidation', () => {
  it('removes only keys with the given prefix', () => {
    const chargeKey = buildCacheKey('charge', 'detail', 1, 'spec-prefix');
    const driveKey = buildCacheKey('drive', 'detail', 1, 'spec-prefix');
    cache.set(chargeKey, { kind: 'charge' }, 1_000);
    cache.set(driveKey, { kind: 'drive' }, 1_000);

    expect(cache.invalidatePrefix('insight:charge:')).toBeGreaterThanOrEqual(1);
    expect(cache.get(chargeKey)).toBeUndefined();
    expect(cache.get(driveKey)).toEqual({ kind: 'drive' });
    cache.delete(driveKey);
  });
});
