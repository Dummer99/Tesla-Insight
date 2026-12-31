import { describe, expect, it } from 'vitest';
import { haversineMeters } from './geo.js';

describe('haversineMeters', () => {
  it('returns 0 for identical points', () => {
    expect(haversineMeters(34.25, 120.16, 34.25, 120.16)).toBe(0);
  });

  it('matches known short-distance reference (~111m per 0.001 lat)', () => {
    const distance = haversineMeters(34.25, 120.16, 34.251, 120.16);
    expect(distance).toBeGreaterThan(105);
    expect(distance).toBeLessThan(118);
  });
});
