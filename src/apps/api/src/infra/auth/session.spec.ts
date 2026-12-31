import { describe, expect, it } from 'vitest';
import {
  SESSION_COOKIE_NAME,
  extractSessionToken,
  hashPassword,
  isSessionTokenRevoked,
  resetRevokedTokensForTest,
  revokeSessionToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './session.js';

describe('password hashing', () => {
  it('verifies the correct password and rejects wrong / malformed hashes', () => {
    const hash = hashPassword('correct horse battery staple');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('correct horse battery staple', hash)).toBe(true);
    expect(verifyPassword('wrong password', hash)).toBe(false);
    expect(verifyPassword('x', 'plain-text-password')).toBe(false);
    expect(verifyPassword('x', 'scrypt$zzzz$zzzz')).toBe(false);
    expect(verifyPassword('x', 'scrypt$00$00')).toBe(false);
  });

  it('uses a random salt so identical passwords produce different hashes', () => {
    expect(hashPassword('same')).not.toBe(hashPassword('same'));
  });
});

describe('session tokens', () => {
  const secret = 's'.repeat(48);

  it('signs and verifies a session payload', () => {
    const signed = signSessionToken('owner', secret, 3600, 1000);
    expect(signed.ttlSeconds).toBe(3600);
    expect(verifySessionToken(signed.token, secret, 1500)).toEqual({
      sub: 'owner',
      iat: 1000,
      exp: 4600,
    });
    expect(verifySessionToken(signed.token, secret, 4600)).toBeNull();
  });

  it('rejects tampered payload, wrong secret and malformed tokens', () => {
    const signed = signSessionToken('owner', secret, 3600, 1000);
    const [body, signature] = signed.token.split('.');
    const forgedBody = Buffer.from(JSON.stringify({ sub: 'admin', iat: 1000, exp: 9999 })).toString(
      'base64url',
    );
    expect(verifySessionToken(`${forgedBody}.${signature}`, secret, 1500)).toBeNull();
    expect(verifySessionToken(signed.token, 'other-secret'.repeat(4), 1500)).toBeNull();
    expect(verifySessionToken('not-a-token', secret, 1500)).toBeNull();
    expect(verifySessionToken(`${body}.${signature}.extra`, secret, 1500)).toBeNull();
  });
});

describe('token revocation', () => {
  it('marks a revoked token until its expiry then forgets it', () => {
    resetRevokedTokensForTest();
    const secret = 'r'.repeat(48);
    const signed = signSessionToken('owner', secret, 60, 1000);
    expect(isSessionTokenRevoked(signed.token, 1000)).toBe(false);
    revokeSessionToken(signed.token, 1000);
    expect(isSessionTokenRevoked(signed.token, 1000)).toBe(true);
    // 过期后随令牌一起失效
    expect(isSessionTokenRevoked(signed.token, 1_060_000)).toBe(false);
    resetRevokedTokensForTest();
  });
});

describe('extractSessionToken', () => {
  it('prefers Authorization Bearer and falls back to the session cookie', () => {
    expect(
      extractSessionToken({
        authorization: 'Bearer abc.def',
        cookie: `${SESSION_COOKIE_NAME}=cookie-token`,
      }),
    ).toBe('abc.def');
    expect(
      extractSessionToken({ cookie: `foo=1; ${SESSION_COOKIE_NAME}=cookie-token; bar=2` }),
    ).toBe('cookie-token');
    expect(extractSessionToken({ cookie: 'foo=1' })).toBeNull();
    expect(extractSessionToken({})).toBeNull();
  });
});
