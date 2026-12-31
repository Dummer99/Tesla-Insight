import { roundTo } from '../../common/utils/index.js';

/** 在线率 state.online_rate：Σonline 时长 / 总时长（%，1 位）；进行中状态由调用方按当前时间截断 */
export interface OnlineRateInput {
  onlineSec: number;
  totalSec: number;
}

export function computeOnlineRate(input: OnlineRateInput): number | null {
  if (!(input.totalSec > 0)) return null;
  const ratio = Math.min(1, Math.max(0, input.onlineSec / input.totalSec));
  return roundTo(ratio * 100, 1);
}

/** 停放时长 state.idle_hours：Σoffline 时长（h，1 位）；无 asleep 时以 offline 近似并在文案标注 */
export interface IdleHoursInput {
  offlineSec: number;
}

export function computeIdleHours(input: IdleHoursInput): number {
  return roundTo(Math.max(0, input.offlineSec) / 3600, 1);
}

export function secondsToHours(seconds: number): number {
  return roundTo(Math.max(0, seconds) / 3600, 1);
}
