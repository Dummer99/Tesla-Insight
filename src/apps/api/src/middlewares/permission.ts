import type { NextFunction, Request, Response } from 'express';
import { API_PREFIX, ERROR_CODES } from '@tesla-insight/shared';
import { AppError } from '../common/errors/index.js';
import { getConfig } from '../config/env.js';
import {
  extractSessionToken,
  isSessionTokenRevoked,
  verifySessionToken,
} from '../infra/auth/index.js';

/** 鉴权上下文（规范 §5.9：单用户场景也保留权限码声明，便于后续扩展多用户） */
export interface AuthContext {
  userId: string;
  permissions: readonly string[];
}

function isLoginEnabled(): boolean {
  const config = getConfig();
  return Boolean(config.AUTH_USERNAME && config.AUTH_PASSWORD_HASH && config.AUTH_SESSION_SECRET);
}

/**
 * 会话解析（ADR-0012）：
 * - 启用登录（AUTH_USERNAME + AUTH_PASSWORD_HASH + AUTH_SESSION_SECRET）时校验 Cookie / Bearer 令牌；
 * - 未启用时保持本地单用户模式（通配权限），行为与旧 attachLocalAuth 一致。
 */
export function attachAuth(req: Request, _res: Response, next: NextFunction): void {
  const config = getConfig();
  if (!isLoginEnabled()) {
    req.auth = { userId: 'local', permissions: ['*'] };
    next();
    return;
  }
  const token = extractSessionToken({
    authorization: req.headers.authorization,
    cookie: req.headers.cookie,
  });
  if (token && config.AUTH_SESSION_SECRET && !isSessionTokenRevoked(token)) {
    const session = verifySessionToken(token, config.AUTH_SESSION_SECRET);
    if (session) req.auth = { userId: session.sub, permissions: ['*'] };
  }
  next();
}

const PUBLIC_API_PATHS = new Set(['/health', '/auth/login', '/auth/status', '/auth/logout']);

/** 全局鉴权闸门：启用登录后，除公开端点与静态资源外一律要求有效会话（401） */
export function authGate(req: Request, _res: Response, next: NextFunction): void {
  if (!isLoginEnabled()) {
    next();
    return;
  }
  if (!req.path.startsWith(`${API_PREFIX}/`)) {
    next();
    return;
  }
  const relative = req.path.slice(API_PREFIX.length);
  if (PUBLIC_API_PATHS.has(relative) || req.auth) {
    next();
    return;
  }
  next(new AppError(ERROR_CODES.UNAUTHORIZED, '未登录或会话已过期', 401));
}

export function hasPermission(auth: AuthContext | undefined, permissionCode: string): boolean {
  if (!auth) return false;
  return auth.permissions.includes('*') || auth.permissions.includes(permissionCode);
}

function forbidden(permissionCode: string): AppError {
  return new AppError(ERROR_CODES.FORBIDDEN, `缺少权限: ${permissionCode}`, 403, {
    permission: permissionCode,
  });
}

/** 路由级权限中间件：requirePermission('drive:read') */
export function requirePermission(permissionCode: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!hasPermission(req.auth, permissionCode)) {
      next(forbidden(permissionCode));
      return;
    }
    next();
  };
}

/** Controller 内动态权限校验（如按命令名映射到 command:unlock 等独立权限码） */
export function assertPermission(req: Request, permissionCode: string): void {
  if (!hasPermission(req.auth, permissionCode)) {
    throw forbidden(permissionCode);
  }
}
