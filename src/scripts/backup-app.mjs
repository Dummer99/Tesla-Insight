/**
 * 备份 app schema（围栏、电价、行程标注、费用覆盖、电池快照、告警、保养、物化快照等自建数据）。
 * 用法：pnpm backup:app（需要本机安装 PostgreSQL 客户端 pg_dump；DATABASE_URL 从 src/.env 读取，不落盘打印）。
 * 恢复：pg_restore --schema=app --no-owner --no-privileges --clean --if-exists -d "$DATABASE_URL" backups/app-schema-<时间>.dump
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(ROOT, '.env');
if (existsSync(envPath)) {
  try {
    process.loadEnvFile(envPath);
  } catch {
    /* 已存在的环境变量优先 */
  }
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('[backup-app] 缺少 DATABASE_URL（请在 src/.env 或环境变量中配置）');
  process.exit(1);
}
const outDir = resolve(ROOT, '../backups');
mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const outFile = resolve(outDir, `app-schema-${stamp}.dump`);
const result = spawnSync(
  'pg_dump',
  [
    '--schema=app',
    '--format=custom',
    '--no-owner',
    '--no-privileges',
    '--file',
    outFile,
    databaseUrl,
  ],
  { stdio: 'inherit' },
);
if (result.error) {
  console.error('[backup-app] 未找到 pg_dump，请先安装 PostgreSQL 客户端工具');
  process.exit(1);
}
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(`[backup-app] 已备份 app schema → ${outFile}`);
