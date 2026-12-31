import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetConfigCache } from '../../config/env.js';
import { hashPassword, verifySessionToken } from '../../infra/auth/index.js';
import { getAuthStatus, isAuthEnabled, login, resetLoginAttemptsForTest } from './auth.service.js';

const AUTH_KEYS = [
  'AUTH_USERNAME',
  'AUTH_PASSWORD_HASH',
  'AUTH_SESSION_SECRET',
  'AUTH_SESSION_TTL_HOURS',
] as const;
const original: Record<string, string | undefined> = {};
for (const key of AUTH_KEYS) original[key] = process.env[key];

const SECRET = 'test-session-secret-'.padEnd(48, 'x');
const PASSWORD_HASH = hashPassword('s3cret-pass');

beforeAll(() => {
  process.env.AUTH_USERNAME = 'owner';
  process.env.AUTH_PASSWORD_HASH = PASSWORD_HASH;
  process.env.AUTH_SESSION_SECRET = SECRET;
  process.env.AUTH_SESSION_TTL_HOURS = '12';
  resetConfigCache();
});

afterAll(() => {
  for (const key of AUTH_KEYS) {
    const value = original[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  resetConfigCache();
});

beforeEach(() => {
  resetLoginAttemptsForTest();
});

describe('auth service (login enabled)', () => {
  it('isAuthEnabled is true when all three env vars are configured', () => {
    expect(isAuthEnabled()).toBe(true);
  });

  it('logs in with correct credentials and issues a verifiable session token', () => {
    const result = login('owner', 's3cret-pass', '1.2.3.4', 1_000_000);
    expect(result.username).toBe('owner');
    expect(result.ttlSeconds).toBe(12 * 3600);
    expect(verifySessionToken(result.token, SECRET, 1500)).toMatchObject({
      sub: 'owner',
      exp: 1000 + 12 * 3600,
    });
  });

  it('rejects wrong password / unknown username with the same UNAUTHORIZED error', () => {
    expect(() => login('owner', 'wrong', 'ip-a')).toThrowError(
      expect.objectContaining({
        code: 'UNAUTHORIZED',
        httpStatus: 401,
        message: '用户名或密码错误',
      }),
    );
    expect(() => login('someone', 's3cret-pass', 'ip-b')).toThrowError(
      expect.objectContaining({ code: 'UNAUTHORIZED', message: '用户名或密码错误' }),
    );
  });

  it('rate limits after 5 failures in the window and resets after the window expires', () => {
    const now = 5_000_000;
    for (let index = 0; index < 5; index += 1) {
      expect(() => login('owner', 'bad', 'ip-limit', now)).toThrowError(
        expect.objectContaining({ code: 'UNAUTHORIZED' }),
      );
    }
    expect(() => login('owner', 's3cret-pass', 'ip-limit', now)).toThrowError(
      expect.objectContaining({ code: 'TOO_MANY_REQUESTS', httpStatus: 429 }),
    );
    expect(login('owner', 's3cret-pass', 'ip-other', now).username).toBe('owner');
    expect(login('owner', 's3cret-pass', 'ip-limit', now + 10 * 60_000).username).toBe('owner');
  });

  it('reports status based on injected auth context', () => {
    expect(getAuthStatus({})).toEqual({ enabled: true, authenticated: false, username: null });
    expect(getAuthStatus({ auth: { userId: 'owner' } })).toEqual({
      enabled: true,
      authenticated: true,
      username: 'owner',
    });
  });
});
