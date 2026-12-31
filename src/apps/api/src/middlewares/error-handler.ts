import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ERROR_CODES } from '@tesla-insight/shared';
import { AppError } from '../common/errors/index.js';
import { errorResponse } from '../common/http/index.js';
import { logger } from '../infra/logger/index.js';

interface BodyParserError {
  type?: string;
  status?: number;
  expose?: boolean;
}

function isJsonSyntaxError(error: unknown): error is BodyParserError & { status: number } {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as BodyParserError;
  return candidate.type === 'entity.parse.failed' && typeof candidate.status === 'number';
}

/** 未匹配路由 → 404 统一失败响应 */
export function notFoundHandler(req: Request, res: Response): void {
  res
    .status(404)
    .json(
      errorResponse(
        ERROR_CODES.NOT_FOUND,
        `路由不存在: ${req.method} ${req.path}`,
        {},
        req.requestId ?? '',
      ),
    );
}

/**
 * 全局错误处理（规范 §5.1 / §5.2）：
 * AppError → 对应状态码；ZodError → 400 VALIDATION_ERROR；其余 → 500 INTERNAL_ERROR。
 */
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  const requestId = req.requestId ?? '';

  if (err instanceof AppError) {
    res.status(err.httpStatus).json(errorResponse(err.code, err.message, err.details, requestId));
    return;
  }

  if (err instanceof ZodError) {
    res
      .status(400)
      .json(
        errorResponse(
          ERROR_CODES.VALIDATION_ERROR,
          '请求参数校验失败',
          { issues: err.issues },
          requestId,
        ),
      );
    return;
  }

  if (isJsonSyntaxError(err)) {
    res
      .status(400)
      .json(errorResponse(ERROR_CODES.VALIDATION_ERROR, '请求体不是合法的 JSON', {}, requestId));
    return;
  }

  logger.error({ err, requestId }, 'unhandled error');
  res.status(500).json(errorResponse(ERROR_CODES.INTERNAL_ERROR, '服务器内部错误', {}, requestId));
}
