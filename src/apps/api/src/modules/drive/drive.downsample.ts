import { TRACK_MIN_DISTANCE_M, TRACK_MIN_INTERVAL_S } from '@tesla-insight/shared';
import { haversineMeters } from '../../common/utils/geo.js';
import { lttbIndices, type LttbInputPoint } from '../../common/utils/lttb.js';

export { lttbIndices };
export type LttbPoint = LttbInputPoint;

export interface TrackRawPoint {
  timeSec: number;
  latitude: number;
  longitude: number;
}

/**
 * 轨迹降采样（规范 §5.7）：距离阈值 50 m 或时间阈值 10 s 保留一点，
 * 结果不超过 maxPoints（超出时按等步长二次抽稀，保留首尾点）。
 */
export function downsampleTrack<T extends TrackRawPoint>(
  points: readonly T[],
  maxPoints: number,
  minDistanceM: number = TRACK_MIN_DISTANCE_M,
  minIntervalS: number = TRACK_MIN_INTERVAL_S,
): T[] {
  if (points.length <= maxPoints) return [...points];
  if (maxPoints < 2) return points.slice(0, Math.max(1, maxPoints));

  const kept: T[] = [];
  let anchor: T | null = null;

  for (const point of points) {
    if (!anchor) {
      kept.push(point);
      anchor = point;
      continue;
    }
    const distance = haversineMeters(
      anchor.latitude,
      anchor.longitude,
      point.latitude,
      point.longitude,
    );
    const elapsed = point.timeSec - anchor.timeSec;
    if (distance >= minDistanceM || elapsed >= minIntervalS) {
      kept.push(point);
      anchor = point;
    }
  }

  const last = points[points.length - 1];
  if (last && kept[kept.length - 1] !== last) kept.push(last);

  if (kept.length <= maxPoints) return kept;

  const result: T[] = [];
  const step = (kept.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints - 1; i += 1) {
    const point = kept[Math.round(i * step)];
    if (point) result.push(point);
  }
  const finalPoint = kept[kept.length - 1];
  if (finalPoint) result.push(finalPoint);
  return result;
}
