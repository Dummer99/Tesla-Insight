import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';

export interface RequestSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * 入参 Zod 校验中间件（规范 §5.3）：
 * 校验结果写入 req.validated，Controller 只读取 req.validated，禁止裸用 req.body/query/params。
 * 校验失败抛出的 ZodError 由全局 errorHandler 转为 400 VALIDATION_ERROR。
 */
export function validate(schemas: RequestSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const validated: Request['validated'] = {};
      if (schemas.params) validated.params = schemas.params.parse(req.params);
      if (schemas.query) validated.query = schemas.query.parse(req.query);
      if (schemas.body) validated.body = schemas.body.parse(req.body);
      req.validated = validated;
      next();
    } catch (error) {
      next(error);
    }
  };
}
