import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * SQL 文件加载器：SQL 以 .sql 文件形式存放于 infra/teslamate/queries/（规范 §4.1），
 * 构建时由 scripts/copy-api-assets.mjs 复制到 dist 对应目录。
 */
const QUERIES_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), 'queries');
const SAFE_RELATIVE_PATH = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*\.sql$/;

const sqlCache = new Map<string, string>();

export function loadSql(relativePath: string): string {
  if (!SAFE_RELATIVE_PATH.test(relativePath)) {
    throw new Error(`非法 SQL 路径: ${relativePath}`);
  }
  const cached = sqlCache.get(relativePath);
  if (cached !== undefined) return cached;

  const sql = readFileSync(resolve(QUERIES_ROOT, relativePath), 'utf8').trim();
  sqlCache.set(relativePath, sql);
  return sql;
}
