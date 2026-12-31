import type { StatusTimelineSegment } from '@tesla-insight/shared';

export type TimelineKind = StatusTimelineSegment['kind'];

export interface RawTimelineSegment {
  kind: TimelineKind;
  startMs: number;
  endMs: number;
}

/** 重叠时的优先级：行驶 > 充电 > 在线/休眠 > 离线 */
const PRIORITY: Record<TimelineKind, number> = {
  drive: 4,
  charge: 3,
  online: 2,
  asleep: 2,
  offline: 1,
};

/**
 * 将当日各类区间（车辆状态 / 行程 / 充电）合成为不重叠的 24h 时间轴（单位：分钟，[0, 1440]）。
 * 无任何区间覆盖的时段按 offline 兜底；相邻同类型区间合并。
 */
export function buildDayTimeline(
  dayStartMs: number,
  dayEndMs: number,
  segments: readonly RawTimelineSegment[],
): StatusTimelineSegment[] {
  const clipped = segments
    .map((segment) => ({
      kind: segment.kind,
      startMs: Math.max(segment.startMs, dayStartMs),
      endMs: Math.min(segment.endMs, dayEndMs),
    }))
    .filter((segment) => segment.endMs > segment.startMs);

  const boundarySet = new Set<number>([dayStartMs, dayEndMs]);
  for (const segment of clipped) {
    boundarySet.add(segment.startMs);
    boundarySet.add(segment.endMs);
  }
  const boundaries = [...boundarySet].sort((a, b) => a - b);

  const merged: RawTimelineSegment[] = [];
  for (let index = 0; index < boundaries.length - 1; index += 1) {
    const start = boundaries[index];
    const end = boundaries[index + 1];
    if (start === undefined || end === undefined || end <= start) continue;

    let bestKind: TimelineKind = 'offline';
    let bestPriority = 0;
    for (const segment of clipped) {
      if (segment.startMs <= start && segment.endMs >= end) {
        const priority = PRIORITY[segment.kind];
        if (priority >= bestPriority) {
          bestPriority = priority;
          bestKind = segment.kind;
        }
      }
    }

    const last = merged[merged.length - 1];
    if (last && last.kind === bestKind) {
      last.endMs = end;
    } else {
      merged.push({ kind: bestKind, startMs: start, endMs: end });
    }
  }

  const minuteSegments = merged
    .map((segment) => ({
      kind: segment.kind,
      startMinute: Math.round((segment.startMs - dayStartMs) / 60_000),
      endMinute: Math.round((segment.endMs - dayStartMs) / 60_000),
    }))
    .filter((segment) => segment.endMinute > segment.startMinute);

  return minuteSegments;
}
