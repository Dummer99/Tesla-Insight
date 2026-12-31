import type { NextFunction, Request, Response } from 'express';

/**
 * 手工刷新语义：前端点击“同步/刷新”时附带 x-bypass-cache: 1 请求头，
 * 对应请求跳过读缓存并回填最新结果（各 Service 的 CacheOptions.bypassCache）。
 */
export function cacheControlMiddleware(req: Request, _res: Response, next: NextFunction): void {
  req.bypassCache = req.header('x-bypass-cache') === '1';
  next();
}
