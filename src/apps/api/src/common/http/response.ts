import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  EmptyData,
  ErrorCode,
} from '@tesla-insight/shared';

/** 成功响应（规范 §5.2） */
export function successResponse<T>(data: T, requestId: string): ApiSuccessResponse<T> {
  return { code: 0, message: 'ok', data, requestId };
}

/** 失败响应（规范 §5.2） */
export function errorResponse(
  code: ErrorCode,
  message: string,
  details: Record<string, unknown>,
  requestId: string,
): ApiErrorResponse {
  return { code, message, details, requestId };
}

/** 数据不足的 200 空态（规范 §5.2：数据不足不是错误） */
export function emptyData(
  reason: ErrorCode,
  extra: { required?: number; actual?: number } = {},
): EmptyData {
  return { items: [], empty: true, reason, ...extra };
}
