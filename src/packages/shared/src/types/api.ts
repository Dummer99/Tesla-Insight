import type { ErrorCode } from '../errors.js';

/** 成功响应包络（规范 §5.2） */
export interface ApiSuccessResponse<T> {
  code: 0;
  message: 'ok';
  data: T;
  requestId: string;
}

/** 失败响应包络（规范 §5.2） */
export interface ApiErrorResponse {
  code: ErrorCode;
  message: string;
  details: Record<string, unknown>;
  requestId: string;
}

/** 数据不足时的 200 空态数据（规范 §5.2：数据不足不是错误） */
export interface EmptyData {
  items: readonly never[];
  empty: true;
  reason: ErrorCode;
  required?: number;
  actual?: number;
}

/** 列表分页信息 */
export interface PageInfo {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
