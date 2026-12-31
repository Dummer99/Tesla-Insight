import { z } from 'zod';
import { DEFAULT_PAGE_SIZE, ERROR_CODES, MAX_PAGE_SIZE } from '@tesla-insight/shared';
import { AppError } from '../errors/index.js';

/** 列表分页参数（规范 §5.3：page 默认 1，pageSize 默认 20、上限 100） */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** 排序参数：sort=field:asc|desc；字段白名单由各模块校验 */
export const sortQuerySchema = z.object({
  sort: z
    .string()
    .regex(/^[a-zA-Z][a-zA-Z0-9_]*:(asc|desc)$/, 'sort 格式应为 field:asc|desc')
    .optional(),
});

export type SortQuery = z.infer<typeof sortQuerySchema>;

export interface ParsedSort {
  field: string;
  direction: 'asc' | 'desc';
}

export interface ParsedPagination {
  page: number;
  pageSize: number;
  offset: number;
}

export function parsePagination(query: PaginationQuery): ParsedPagination {
  return {
    page: query.page,
    pageSize: query.pageSize,
    offset: (query.page - 1) * query.pageSize,
  };
}

export function parseSort(sort: string | undefined): ParsedSort | null {
  if (!sort) return null;
  const [field, direction] = sort.split(':');
  if (!field || (direction !== 'asc' && direction !== 'desc')) return null;
  return { field, direction };
}

/** 时间范围参数：ISO 8601 带时区（Z 或 ±hh:mm） */
export const timeRangeQuerySchema = z.object({
  from: z.iso.datetime({ offset: true }),
  to: z.iso.datetime({ offset: true }),
});

export type TimeRangeQuery = z.infer<typeof timeRangeQuerySchema>;

export interface TimeRange {
  from: Date;
  to: Date;
}

/** 将已校验的时间范围转为 Date；from > to 抛 INVALID_RANGE（400） */
export function toTimeRange(query: TimeRangeQuery): TimeRange {
  const from = new Date(query.from);
  const to = new Date(query.to);
  if (from.getTime() > to.getTime()) {
    throw new AppError(ERROR_CODES.INVALID_RANGE, 'from 不能晚于 to', 400);
  }
  return { from, to };
}
