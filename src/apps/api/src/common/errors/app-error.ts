import { ERROR_HTTP_STATUS, type ErrorCode } from '@tesla-insight/shared';

/**
 * 业务错误统一类型（规范 §5.2）。
 * 由全局 errorHandler 转换为统一失败响应；未捕获错误一律转 INTERNAL_ERROR。
 */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;
  readonly details: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    httpStatus?: number,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatus ?? ERROR_HTTP_STATUS[code];
    this.details = details;
  }

  static isAppError(error: unknown): error is AppError {
    return error instanceof AppError;
  }
}
