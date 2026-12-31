/** ISO 8601 带时区时间戳（Z 或 ±hh:mm） */
const ISO_WITH_TIMEZONE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})$/;

/**
 * 时区工具（规范 §5.5）：
 * - API 输出一律 ISO 8601 带 Z（toIsoUtc）
 * - TeslaMate 时间列为 timestamp without time zone（约定 UTC），
 *   查询参数必须传 UTC 墙上时间字符串（toUtcTimestamp），避免会话时区偏移
 */
export function toIsoUtc(date: Date): string {
  return date.toISOString();
}

export function toUtcTimestamp(date: Date): string {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

export function isIsoWithTimezone(value: string): boolean {
  return ISO_WITH_TIMEZONE.test(value);
}

/** 解析已校验为带时区的 ISO 字符串；非法输入抛 RangeError */
export function parseIsoWithTimezone(value: string): Date {
  if (!isIsoWithTimezone(value)) {
    throw new RangeError(`时间字符串必须为 ISO 8601 且带时区: ${value}`);
  }
  return new Date(value);
}

/** 展示/切日时区 Asia/Shanghai：固定 UTC+8，无夏令时 */
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export interface DayRange {
  /** YYYY-MM-DD（Asia/Shanghai） */
  date: string;
  /** 当日 00:00:00 +08:00 对应的 UTC 时刻 */
  start: Date;
  /** 次日 00:00:00 +08:00 对应的 UTC 时刻（半开区间上界） */
  end: Date;
}

/** 给定时刻在 Asia/Shanghai 的日期字符串 YYYY-MM-DD */
export function shanghaiDateString(at: Date = new Date()): string {
  return new Date(at.getTime() + SHANGHAI_OFFSET_MS).toISOString().slice(0, 10);
}

/** 对 YYYY-MM-DD 做自然日加减，返回新的 YYYY-MM-DD */
export function shiftDateString(dateStr: string, deltaDays: number): string {
  if (!DATE_ONLY.test(dateStr)) throw new RangeError(`日期格式应为 YYYY-MM-DD: ${dateStr}`);
  const base = new Date(`${dateStr}T00:00:00Z`);
  return new Date(base.getTime() + deltaDays * DAY_MS).toISOString().slice(0, 10);
}

/** 取某日（Asia/Shanghai）的 [start, end) UTC 区间；缺省为今天 */
export function getShanghaiDayRange(dateStr?: string): DayRange {
  const date = dateStr ?? shanghaiDateString();
  if (!DATE_ONLY.test(date)) throw new RangeError(`日期格式应为 YYYY-MM-DD: ${date}`);
  const start = new Date(`${date}T00:00:00+08:00`);
  const end = new Date(start.getTime() + DAY_MS);
  return { date, start, end };
}

export type PeriodKind = 'week' | 'month' | 'year';

export interface PeriodRange {
  kind: PeriodKind;
  /** week: 周一的 YYYY-MM-DD；month: YYYY-MM */
  key: string;
  label: string;
  /** Asia/Shanghai 起始日 YYYY-MM-DD（含） */
  fromDate: string;
  /** Asia/Shanghai 结束日 YYYY-MM-DD（不含，半开区间） */
  toDate: string;
  start: Date;
  end: Date;
}

/**
 * 计算 Asia/Shanghai 自然周（周一 00:00 起）或自然月的半开区间 [start, end)。
 * anchorDate 为锚定日 YYYY-MM-DD（Asia/Shanghai），缺省为今天。
 */
export function getShanghaiPeriodRange(kind: PeriodKind, anchorDate?: string): PeriodRange {
  const anchor = anchorDate ?? shanghaiDateString();
  if (!DATE_ONLY.test(anchor)) throw new RangeError(`日期格式应为 YYYY-MM-DD: ${anchor}`);

  if (kind === 'month') {
    const key = anchor.slice(0, 7);
    const year = Number(key.slice(0, 4));
    const month = Number(key.slice(5, 7));
    const fromDate = `${key}-01`;
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const toDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
    return {
      kind,
      key,
      label: `${year} 年 ${month} 月`,
      fromDate,
      toDate,
      start: new Date(`${fromDate}T00:00:00+08:00`),
      end: new Date(`${toDate}T00:00:00+08:00`),
    };
  }

  if (kind === 'year') {
    const year = Number(anchor.slice(0, 4));
    const fromDate = `${year}-01-01`;
    const toDate = `${year + 1}-01-01`;
    return {
      kind,
      key: String(year),
      label: `${year} 年`,
      fromDate,
      toDate,
      start: new Date(`${fromDate}T00:00:00+08:00`),
      end: new Date(`${toDate}T00:00:00+08:00`),
    };
  }

  // week：周一为一周起点
  const base = new Date(`${anchor}T00:00:00Z`);
  const weekday = base.getUTCDay(); // 0=周日 … 6=周六
  const offsetToMonday = (weekday + 6) % 7;
  const monday = new Date(base.getTime() - offsetToMonday * DAY_MS);
  const fromDate = monday.toISOString().slice(0, 10);
  const sunday = new Date(monday.getTime() + 6 * DAY_MS).toISOString().slice(0, 10);
  const nextMonday = new Date(monday.getTime() + 7 * DAY_MS).toISOString().slice(0, 10);
  return {
    kind,
    key: fromDate,
    label: `${fromDate} ~ ${sunday}`,
    fromDate,
    toDate: nextMonday,
    start: new Date(`${fromDate}T00:00:00+08:00`),
    end: new Date(`${nextMonday}T00:00:00+08:00`),
  };
}

/**
 * 上一周期范围：
 * - 当前周期已结束（历史周/月/年）：返回完整上一自然周期；
 * - 当前周期进行中（now 落在 [start, end)）：上一周期截断为与本期已过去时长等长（同长度周期对比），
 *   避免「本期 4 天 vs 上期完整 7 天」造成失真的环比（ADR-0016）。
 */
export function getPreviousPeriodRange(range: PeriodRange, now: Date = new Date()): PeriodRange {
  const natural = getShanghaiPeriodRange(range.kind, shiftDateString(range.fromDate, -1));
  const nowMs = now.getTime();
  if (nowMs < range.start.getTime() || nowMs >= range.end.getTime()) return natural;
  const elapsedMs = nowMs - range.start.getTime();
  const prevEndMs = Math.min(natural.end.getTime(), natural.start.getTime() + elapsedMs);
  if (prevEndMs >= natural.end.getTime()) return natural;
  const prevEnd = new Date(Math.max(prevEndMs, natural.start.getTime()));
  const inclusiveEndDay = shanghaiDateString(
    new Date(Math.max(prevEnd.getTime() - 1, natural.start.getTime())),
  );
  return {
    ...natural,
    end: prevEnd,
    label: `${natural.fromDate} ~ ${inclusiveEndDay}`,
  };
}

export function getNextPeriodRange(range: PeriodRange): PeriodRange {
  return getShanghaiPeriodRange(range.kind, range.toDate);
}

/** 列出 [fromDate, toDate) 内的全部 YYYY-MM-DD（Asia/Shanghai 自然日） */
export function listDateStrings(fromDate: string, toDate: string): string[] {
  const result: string[] = [];
  let cursor = fromDate;
  while (cursor < toDate) {
    result.push(cursor);
    cursor = shiftDateString(cursor, 1);
  }
  return result;
}
