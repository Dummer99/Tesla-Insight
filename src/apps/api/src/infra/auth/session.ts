import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/**
 * 单账号会话基础设施（ADR-0012）：
 * - 口令使用 scrypt 加盐哈希（格式 `scrypt$<saltHex>$<hashHex>`），绝不明文存储/记录；
 * - 会话令牌为无状态 HMAC-SHA256 签名（`<base64url payload>.<base64url sig>`），可经 httpOnly Cookie 或 Bearer 传递；
 * - 不引入第三方依赖。
 */

export const SESSION_COOKIE_NAME = 'ti_session';

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;
const HASH_PREFIX = 'scrypt';

export function hashPassword(password: string, salt: Buffer = randomBytes(SALT_BYTES)): string {
  const hash = scryptSync(password, salt, KEY_LENGTH, SCRYPT_PARAMS);
  return `${HASH_PREFIX}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== HASH_PREFIX) return false;
  const saltHex = parts[1];
  const hashHex = parts[2];
  if (!saltHex || !hashHex) return false;
  if (!/^[0-9a-f]+$/i.test(saltHex) || !/^[0-9a-f]+$/i.test(hashHex)) return false;
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (salt.length < 8 || expected.length !== KEY_LENGTH) return false;
  try {
    const actual = scryptSync(password, salt, expected.length, SCRYPT_PARAMS);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export interface SessionPayload {
  sub: string;
  iat: number;
  exp: number;
}

export interface SignedSession {
  token: string;
  expiresAt: string;
  ttlSeconds: number;
}

export function signSessionToken(
  username: string,
  secret: string,
  ttlSeconds: number,
  nowSec: number = Math.floor(Date.now() / 1000),
): SignedSession {
  const payload: SessionPayload = { sub: username, iat: nowSec, exp: nowSec + ttlSeconds };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = createHmac('sha256', secret).update(body).digest('base64url');
  return {
    token: `${body}.${signature}`,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
    ttlSeconds,
  };
}

export function verifySessionToken(
  token: string,
  secret: string,
  nowSec: number = Math.floor(Date.now() / 1000),
): SessionPayload | null {
  const dot = token.indexOf('.');
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return null;
  const body = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  if (!body || !signature) return null;

  const expected = createHmac('sha256', secret).update(body).digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;

  try {
    const parsed: unknown = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.sub !== 'string' || record.sub === '') return null;
    if (typeof record.iat !== 'number' || typeof record.exp !== 'number') return null;
    if (record.exp <= nowSec) return null;
    return { sub: record.sub, iat: record.iat, exp: record.exp };
  } catch {
    return null;
  }
}

/** 进程内令牌吊销表（登出立即失效；单进程部署足够，多实例需替换为 Redis——见 ADR-0012） */
const revokedTokens = new Map<string, number>();

function readTokenExpiryMs(token: string): number | null {
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(token.slice(0, dot), 'base64url').toString('utf8'),
    );
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.exp !== 'number') return null;
    return record.exp * 1000;
  } catch {
    return null;
  }
}

/** 吊销会话令牌（登出时调用）；已过期条目顺带清理 */
export function revokeSessionToken(token: string, nowMs: number = Date.now()): void {
  for (const [stored, expiresAt] of revokedTokens) {
    if (expiresAt <= nowMs) revokedTokens.delete(stored);
  }
  const expiresAt = readTokenExpiryMs(token);
  if (expiresAt !== null && expiresAt > nowMs) revokedTokens.set(token, expiresAt);
}

export function isSessionTokenRevoked(token: string, nowMs: number = Date.now()): boolean {
  const expiresAt = revokedTokens.get(token);
  if (expiresAt === undefined) return false;
  if (expiresAt <= nowMs) {
    revokedTokens.delete(token);
    return false;
  }
  return true;
}

export function resetRevokedTokensForTest(): void {
  revokedTokens.clear();
}

export interface SessionRequestHeaders {
  authorization?: string | undefined;
  cookie?: string | undefined;
}

/** 提取会话令牌：优先 Authorization: Bearer，其次 Cookie ti_session */
export function extractSessionToken(headers: SessionRequestHeaders): string | null {
  const authorization = headers.authorization;
  if (authorization) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    if (match?.[1]) return match[1].trim();
  }
  const cookie = headers.cookie;
  if (!cookie) return null;
  for (const part of cookie.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    if (name !== SESSION_COOKIE_NAME) continue;
    const value = part.slice(eq + 1).trim();
    if (!value) return null;
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}
