/**
 * G11 静态门禁：扫描 infra/teslamate 下的 .sql 文件。
 * - 必须以 SELECT / WITH 开头，单语句
 * - 禁用 DML/DDL/锁子句关键字
 * - 禁止 SELECT *、private.、模板插值
 * - 占位符必须从 $1 起连续编号
 * - 必须声明 -- @scope；时间序列表必须带 car_id 过滤与 scope.carId；
 *   positions / charges / states 还必须声明时间窗（from+to）或主键范围（driveId/chargingProcessId(s)）
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const QUERIES_DIR = resolve(ROOT, 'apps/api/src/infra/teslamate/queries');

const BANNED_KEYWORDS =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|GRANT|REVOKE|CREATE|MERGE|COPY|VACUUM|ANALYZE|REINDEX|CLUSTER|CALL|DO|INTO|REFRESH)\b/i;
const LOCKING_CLAUSE = /\bFOR\s+(?:NO\s+KEY\s+UPDATE|KEY\s+SHARE|UPDATE|SHARE)\b/i;
const SELECT_STAR = /\bSELECT\s+(?:DISTINCT\s+)?(?:[A-Za-z_"][\w".]*\.)?\*/i;
const QUALIFIED_STAR = /\b[A-Za-z_][A-Za-z0-9_]*\.\*/;
const PRIVATE_SCHEMA = /\bprivate\s*\./i;
const TIME_SERIES_TABLES =
  /\b(?:FROM|JOIN)\s+(?:public\.)?(drives|positions|charges|charging_processes|states|updates)\b/i;
/** 自带 car_id 列、必须在 SQL 中显式按 car_id 过滤的表（charges 经 charging_processes 归属） */
const CAR_ID_TABLES =
  /\b(?:FROM|JOIN)\s+(?:public\.)?(drives|positions|charging_processes|states|updates)\b/i;
const STRICT_SCOPE_TABLES = /\b(?:FROM|JOIN)\s+(?:public\.)?(positions|charges|states)\b/i;
const CAR_ID_FILTER = /(?:\b[A-Za-z_][A-Za-z0-9_]*\.)?\bcar_id\s*=/i;

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (full.endsWith('.sql')) acc.push(full);
  }
  return acc;
}

function fail(message) {
  console.error(`[check-sql] 失败：${message}`);
  process.exit(1);
}

let files;
try {
  files = walk(QUERIES_DIR);
} catch (error) {
  fail(`无法读取查询目录 ${relative(ROOT, QUERIES_DIR)}: ${error.message}`);
}

let failed = false;

for (const file of files) {
  const rel = relative(QUERIES_DIR, file).replace(/\\/g, '/');
  const raw = readFileSync(file, 'utf8');
  const errors = [];

  const scopeMatch = raw.match(/^[ \t]*--[ \t]*@scope[ \t]+([A-Za-z0-9, \t]+)$/m);
  const declaredScope = scopeMatch
    ? scopeMatch[1]
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
  if (!scopeMatch) {
    errors.push('缺少 `-- @scope ...` 元数据声明');
  }

  const body = raw
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .trim();

  if (!/^(?:SELECT|WITH)\b/i.test(body)) {
    errors.push('SQL 必须以 SELECT 或 WITH 开头');
  }
  if (body.replace(/;+\s*$/, '').includes(';')) {
    errors.push('不允许多语句（检测到语句内分号）');
  }

  const banned = BANNED_KEYWORDS.exec(body);
  if (banned) errors.push(`包含禁用关键字 ${banned[1].toUpperCase()}`);
  if (LOCKING_CLAUSE.test(body)) errors.push('禁止加锁子句（FOR UPDATE / FOR SHARE）');
  if (SELECT_STAR.test(body)) errors.push('禁止 SELECT *，必须显式列出字段');
  if (QUALIFIED_STAR.test(body)) errors.push('禁止 alias.* 通配选择，必须显式列出字段');
  if (PRIVATE_SCHEMA.test(body)) errors.push('禁止访问 private schema');
  if (/\$\{/.test(body)) errors.push('禁止模板插值，必须使用 $1..$n 占位符');

  const indexes = [...new Set([...body.matchAll(/\$(\d+)/g)].map((m) => Number(m[1])))].sort(
    (a, b) => a - b,
  );
  for (let i = 0; i < indexes.length; i += 1) {
    if (indexes[i] !== i + 1) {
      errors.push(
        `占位符必须从 $1 起连续编号，实际序列: ${indexes.map((n) => `$${n}`).join(', ')}`,
      );
      break;
    }
  }

  if (TIME_SERIES_TABLES.test(body)) {
    if (CAR_ID_TABLES.test(body) && !CAR_ID_FILTER.test(body)) {
      errors.push('时间序列表查询必须显式包含 car_id 过滤条件');
    }
    if (!declaredScope.includes('carId')) errors.push('@scope 必须声明 carId');
  }
  if (STRICT_SCOPE_TABLES.test(body)) {
    const hasWindow = declaredScope.includes('from') && declaredScope.includes('to');
    const hasKeyScope = ['driveId', 'driveIds', 'chargingProcessId', 'chargingProcessIds'].some(
      (key) => declaredScope.includes(key),
    );
    if (!hasWindow && !hasKeyScope) {
      errors.push(
        'positions/charges/states 查询的 @scope 必须含 from+to 或 driveId/chargingProcessId(s)',
      );
    }
  }

  if (errors.length > 0) {
    failed = true;
    console.error(`  ✗ ${rel}`);
    for (const error of errors) console.error(`      - ${error}`);
  }
}

if (failed) fail(`共 ${files.length} 个 SQL 文件存在不合规项`);
console.log(`[check-sql] 通过（扫描 ${files.length} 个 SQL 文件）`);
