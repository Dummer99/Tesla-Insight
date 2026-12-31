import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(ROOT, 'apps/api');
const source = resolve(apiDir, 'src/infra/teslamate/queries');
const target = resolve(apiDir, 'dist/infra/teslamate/queries');

if (!existsSync(resolve(apiDir, 'dist'))) {
  console.log('[copy-api-assets] apps/api/dist 不存在，跳过');
  process.exit(0);
}

mkdirSync(dirname(target), { recursive: true });
cpSync(source, target, { recursive: true });
console.log('[copy-api-assets] 已复制 .sql 查询文件 → dist/infra/teslamate/queries');
