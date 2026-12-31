import { ERROR_CODES, type AuthStatusResponse, type LoginResponse } from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import { getConfig } from '../../config/env.js';
import {
  SESSION_COOKIE_NAME,
  extractSessionToken,
  revokeSessionToken,
  signSessionToken,
  verifyPassword,
} from '../../infra/auth/index.js';

/** 会话 Cookie 名（供 controller 设置/清除；控制器不直接依赖 infra） */
export const AUTH_SESSION_COOKIE_NAME = SESSION_COOKIE_NAME;

/** 登出时吊销请求携带的会话令牌（Cookie 或 Bearer） */
export function revokeSessionFromHeaders(headers: {
  authorization?: string | undefined;
  cookie?: string | undefined;
}): void {
  const token = extractSessionToken(headers);
  if (token) revokeSessionToken(token);
}

/**
 * 单账号登录服务（ADR-0012）：
 * - 仅在同时配置 AUTH_USERNAME / AUTH_PASSWORD_HASH / AUTH_SESSION_SECRET 时启用；
 * - 未启用时保持本地单用户模式（status.enabled=false, authenticated=true）；
 * - 登录失败固定返回 401「用户名或密码错误」，同一来源 10 分钟内最多 5 次失败（429）。
 */

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 10 * 60_000;
/** 固定占位哈希：用户名不匹配时也执行一次 scrypt，避免通过响应时间枚举用户名 */
const DUMMY_HASH = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`;

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const attempts = new Map<string, AttemptRecord>();

export function resetLoginAttemptsForTest(): void {
  attempts.clear();
}

export function isAuthEnabled(): boolean {
  const config = getConfig();
  return Boolean(config.AUTH_USERNAME && config.AUTH_PASSWORD_HASH && config.AUTH_SESSION_SECRET);
}

function checkRateLimit(clientKey: string, nowMs: number): void {
  const entry = attempts.get(clientKey);
  if (!entry) return;
  if (entry.resetAt <= nowMs) {
    attempts.delete(clientKey);
    return;
  }
  if (entry.count >= LOGIN_MAX_ATTEMPTS) {
    throw new AppError(ERROR_CODES.TOO_MANY_REQUESTS, '登录尝试过于频繁，请稍后再试', 429, {
      retryAfterSec: Math.ceil((entry.resetAt - nowMs) / 1000),
    });
  }
}

function recordFailure(clientKey: string, nowMs: number): void {
  const entry = attempts.get(clientKey);
  if (!entry || entry.resetAt <= nowMs) {
    attempts.set(clientKey, { count: 1, resetAt: nowMs + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function login(
  username: string,
  password: string,
  clientKey: string,
  nowMs: number = Date.now(),
): LoginResponse {
  if (!isAuthEnabled()) {
    throw new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      '当前未启用登录（未配置 AUTH_USERNAME / AUTH_PASSWORD_HASH / AUTH_SESSION_SECRET）',
      400,
    );
  }
  checkRateLimit(clientKey, nowMs);
  const config = getConfig();
  const expectedUsername = config.AUTH_USERNAME as string;
  const storedHash = config.AUTH_PASSWORD_HASH as string;
  const secret = config.AUTH_SESSION_SECRET as string;

  const passwordOk = verifyPassword(
    password,
    username === expectedUsername ? storedHash : DUMMY_HASH,
  );
  if (username !== expectedUsername || !passwordOk) {
    recordFailure(clientKey, nowMs);
    throw new AppError(ERROR_CODES.UNAUTHORIZED, '用户名或密码错误', 401);
  }

  attempts.delete(clientKey);
  const ttlSeconds = config.AUTH_SESSION_TTL_HOURS * 3600;
  const signed = signSessionToken(expectedUsername, secret, ttlSeconds, Math.floor(nowMs / 1000));
  return {
    username: expectedUsername,
    token: signed.token,
    expiresAt: signed.expiresAt,
    ttlSeconds: signed.ttlSeconds,
  };
}

export function getAuthStatus(req: { auth?: { userId: string } }): AuthStatusResponse {
  if (!isAuthEnabled()) {
    return { enabled: false, authenticated: true, username: null };
  }
  return {
    enabled: true,
    authenticated: Boolean(req.auth),
    username: req.auth?.userId ?? null,
  };
}
