/**
 * 生成单账号登录口令哈希（ADR-0012）。
 * 用法：node scripts/hash-password.mjs <password>
 * 输出：AUTH_PASSWORD_HASH=scrypt$<saltHex>$<hashHex>（写入 gitignored 的 src/.env）
 */
import { randomBytes, scryptSync } from 'node:crypto';

const password = process.argv[2] ?? '';
if (!password) {
  console.error('用法: node scripts/hash-password.mjs <password>');
  process.exit(1);
}
const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
console.log(`AUTH_PASSWORD_HASH=scrypt$${salt.toString('hex')}$${hash.toString('hex')}`);
