import { describe, expect, it } from 'vitest';
import { downsampleTrack, lttbIndices, type TrackRawPoint } from './drive.downsample.js';

describe('lttbIndices', () => {
  it('returns all indices when threshold is not smaller than input', () => {
    expect(
      lttbIndices(
        [
          { x: 0, y: 1 },
          { x: 1, y: 2 },
        ],
        10,
      ),
    ).toEqual([0, 1]);
  });

  it('keeps first and last and respects threshold', () => {
    const points = Array.from({ length: 1000 }, (_, i) => ({
      x: i,
      y: Math.sin(i / 20) * 50 + (i === 500 ? 200 : 0),
    }));
    const selected = lttbIndices(points, 100);
    expect(selected.length).toBeLessThanOrEqual(100);
    expect(selected[0]).toBe(0);
    expect(selected[selected.length - 1]).toBe(999);
    // 保持单调递增
    for (let i = 1; i < selected.length; i += 1) {
      expect(selected[i]!).toBeGreaterThan(selected[i - 1]!);
    }
  });

  it('captures the largest deviation peak', () => {
    const points = Array.from({ length: 200 }, (_, i) => ({
      x: i,
      y: i === 100 ? 1000 : 0,
    }));
    const selected = lttbIndices(points, 10);
    expect(selected).toContain(100);
  });
});

describe('downsampleTrack', () => {
  function linePoints(count: number, spacingDeg = 0.0001): TrackRawPoint[] {
    return Array.from({ length: count }, (_, i) => ({
      timeSec: i * 2,
      latitude: 34.25 + i * spacingDeg,
      longitude: 120.16,
    }));
  }

  it('returns input unchanged when within limit', () => {
    const points = linePoints(10);
    expect(downsampleTrack(points, 800)).toEqual(points);
  });

  it('caps output at maxPoints and keeps first/last', () => {
    const points = linePoints(5000, 0.0005); // 约 55m 间隔，远超 800 点需二次抽稀
    const result = downsampleTrack(points, 800);
    expect(result.length).toBeLessThanOrEqual(800);
    expect(result[0]).toEqual(points[0]);
    expect(result[result.length - 1]).toEqual(points[points.length - 1]);
  });

  it('keeps points by distance threshold when dense', () => {
    // 两点相距约 11m，时间间隔 1s → 不满足 50m/10s，应被跳过
    const points: TrackRawPoint[] = [
      { timeSec: 0, latitude: 34.25, longitude: 120.16 },
      { timeSec: 1, latitude: 34.2501, longitude: 120.16 },
      { timeSec: 11, latitude: 34.2502, longitude: 120.16 },
    ];
    // 3 点未超过 maxPoints 时直接返回；设上限 2 触发降采样路径
    const result = downsampleTrack(points, 2);
    expect(result[0]).toEqual(points[0]);
    expect(result[result.length - 1]).toEqual(points[2]);
  });
});
