import dayjs, { type Dayjs } from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);
dayjs.extend(timezone);

/** 展示与切日时区（规范 §5.5：API 输出 UTC，展示统一 Asia/Shanghai） */
export const DISPLAY_TZ = 'Asia/Shanghai';

export function toLocal(iso: string): Dayjs {
  return dayjs(iso).tz(DISPLAY_TZ);
}

export function nowLocal(): Dayjs {
  return dayjs().tz(DISPLAY_TZ);
}

/** MM/DD */
export function formatMonthDay(iso: string): string {
  return toLocal(iso).format('MM/DD');
}

/** HH:mm */
export function formatClock(iso: string): string {
  return toLocal(iso).format('HH:mm');
}

/** MM/DD HH:mm */
export function formatDateTime(iso: string): string {
  return toLocal(iso).format('MM/DD HH:mm');
}

/** Asia/Shanghai 自然日键 YYYY-MM-DD（用于按日分组，与 formatDayLabel 口径一致） */
export function localDateKey(iso: string): string {
  return toLocal(iso).format('YYYY-MM-DD');
}

/** 12 月 30 日 */
export function formatDayLabel(iso: string): string {
  const date = toLocal(iso);
  return `${date.month() + 1} 月 ${date.date()} 日`;
}

/** 12 月 30 日 00:28 – 00:42 */
export function formatDateTimeRange(startIso: string, endIso: string | null): string {
  const start = toLocal(startIso);
  if (!endIso) return `${start.month() + 1} 月 ${start.date()} 日 ${start.format('HH:mm')} 起`;
  const end = toLocal(endIso);
  if (start.isSame(end, 'day')) {
    return `${start.month() + 1} 月 ${start.date()} 日 ${start.format('HH:mm')} – ${end.format('HH:mm')}`;
  }
  return `${start.month() + 1} 月 ${start.date()} 日 ${start.format('HH:mm')} – ${end.month() + 1} 月 ${end.date()} 日 ${end.format('HH:mm')}`;
}

/** MM/DD HH:mm – HH:mm */
export function formatShortRange(startIso: string, endIso: string | null): string {
  const start = toLocal(startIso);
  if (!endIso) return `${start.format('MM/DD HH:mm')} 起`;
  const end = toLocal(endIso);
  if (start.isSame(end, 'day')) {
    return `${start.format('MM/DD HH:mm')} – ${end.format('HH:mm')}`;
  }
  return `${start.format('MM/DD HH:mm')} – ${end.format('MM/DD HH:mm')}`;
}

export function formatDurationMinutes(minutes: number | null): string {
  if (minutes === null || Number.isNaN(minutes)) return '—';
  return `${Math.max(0, Math.round(minutes))} 分钟`;
}

/** 相对时间：刚刚 / X 分钟前 / X 小时前 / MM/DD HH:mm */
export function formatRelativeFromNow(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs)) return '—';
  if (diffMs < 60_000) return '刚刚';
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  return formatDateTime(iso);
}

/** 今日（Asia/Shanghai）[00:00, 次日 00:00) 的 UTC ISO 区间 */
export function todayRangeIso(): { from: string; to: string } {
  const start = nowLocal().startOf('day');
  const end = start.add(1, 'day');
  return { from: start.utc().toISOString(), to: end.utc().toISOString() };
}

/** 近 n 天（含今日，Asia/Shanghai）的 UTC ISO 区间 */
export function lastDaysRangeIso(days: number): { from: string; to: string } {
  const start = nowLocal()
    .startOf('day')
    .subtract(days - 1, 'day');
  const end = nowLocal().startOf('day').add(1, 'day');
  return { from: start.utc().toISOString(), to: end.utc().toISOString() };
}
