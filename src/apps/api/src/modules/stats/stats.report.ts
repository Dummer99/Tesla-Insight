import type { ReportPeriodInfo } from '@tesla-insight/shared';
import { roundTo, type PeriodRange } from '../../common/utils/index.js';

export function toPeriodInfo(range: PeriodRange): ReportPeriodInfo {
  return {
    kind: range.kind,
    key: range.key,
    label: range.label,
    from: range.start.toISOString(),
    to: range.end.toISOString(),
  };
}

/** 环比变化百分比（%，1 位）；任一侧为空返回 null；上期为 0 时仅当本期也为 0 返回 0 */
export function percentChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return roundTo(((current - previous) / Math.abs(previous)) * 100, 1);
}
