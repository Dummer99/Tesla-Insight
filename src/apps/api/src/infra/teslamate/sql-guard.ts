import { ERROR_CODES, MAX_RAW_ROWS } from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import { isIsoWithTimezone } from '../../common/utils/index.js';

/**
 * TeslaMate 只读 SQL 查询守卫（规范 §5.4.2，G11 运行时部分）。
 * 静态部分由 scripts/check-sql.mjs 在 CI 中校验；这里是执行前最后一道防线。
 */

export type QueryKind = 'interactive' | 'report';

/** 查询范围声明（规范 §5.4.2）。所有查询必须声明 carId。 */
export interface QueryScope {
  carId: number;
  from?: Date | string;
  to?: Date | string;
  driveId?: number;
  driveIds?: readonly number[];
  chargingProcessId?: number;
  chargingProcessIds?: readonly number[];
}

export interface ReadOnlyQueryOptions {
  /** interactive=3s，report=10s（statement_timeout） */
  kind?: QueryKind;
  /** 返回行数上限，不得超过 MAX_RAW_ROWS(5000) */
  maxRows?: number;
}

const READ_PREFIX = /^(?:SELECT|WITH)\b/i;

/** DML / DDL / 会话写操作关键字（按词边界匹配） */
const BANNED_KEYWORDS =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|GRANT|REVOKE|CREATE|MERGE|COPY|VACUUM|ANALYZE|REINDEX|CLUSTER|CALL|DO|INTO|REFRESH)\b/i;

const LOCKING_CLAUSE = /\bFOR\s+(?:NO\s+KEY\s+UPDATE|KEY\s+SHARE|UPDATE|SHARE)\b/i;

/** 禁止 SELECT * 与 alias.*（count(*) 不受影响） */
const SELECT_STAR = /\bSELECT\s+(?:DISTINCT\s+)?(?:[\w"]+\.)?\*/i;
const QUALIFIED_STAR = /\b[A-Za-z_][A-Za-z0-9_]*\.\*/;

/** private schema 仅存放 TeslaMate 令牌，禁止任何访问 */
const PRIVATE_SCHEMA = /\bprivate\s*\./i;

/** 严格范围校验的表：positions / charges / states（规范 §5.4.2） */
const STRICT_SCOPE_TABLES = /\b(?:FROM|JOIN)\s+(?:public\.)?(positions|charges|states)\b/i;

/** 自带 car_id 列的时间序列表：SQL 中必须显式出现 car_id 过滤（charges 经 charging_processes 归属，不在其列） */
const CAR_SCOPED_TABLES =
  /\b(?:FROM|JOIN)\s+(?:public\.)?(drives|positions|charging_processes|states|updates)\b/i;

const PLACEHOLDER_PATTERN = /\$(\d+)/g;

function guardViolation(message: string, details: Record<string, unknown> = {}): AppError {
  return new AppError(ERROR_CODES.QUERY_GUARD_VIOLATION, message, 500, details);
}

/** 去掉 -- 行注释与块注释，避免注释中的关键字造成误报 */
export function stripSqlComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}

/** 去掉末尾分号后的主体；若仍含分号说明存在多语句 */
function normalizeStatement(sql: string): string {
  return sql.trim().replace(/;+\s*$/, '');
}

export function collectPlaceholders(sql: string): number[] {
  const indexes = new Set<number>();
  for (const match of sql.matchAll(PLACEHOLDER_PATTERN)) {
    const index = Number(match[1]);
    if (!Number.isInteger(index) || index < 1) {
      throw guardViolation(`非法参数占位符: ${match[0]}`);
    }
    indexes.add(index);
  }
  return [...indexes].sort((a, b) => a - b);
}

/** 校验 SQL 只读性：首关键字、单语句、禁用关键字、锁子句、SELECT *、private schema */
export function assertReadOnlySql(sql: string): void {
  const statement = normalizeStatement(sql);
  if (statement.length === 0) {
    throw guardViolation('SQL 不能为空');
  }
  const body = stripSqlComments(statement);
  const trimmedBody = body.trim();
  if (trimmedBody.length === 0) {
    throw guardViolation('SQL 不能为空');
  }
  if (!READ_PREFIX.test(trimmedBody)) {
    throw guardViolation('SQL 必须以 SELECT 或 WITH 开头');
  }
  if (body.includes(';')) {
    throw guardViolation('SQL 不允许多语句执行');
  }
  if (statement.includes('${')) {
    throw guardViolation('SQL 禁止模板字符串插值，必须使用 $1..$n 参数化占位符');
  }

  const banned = BANNED_KEYWORDS.exec(body);
  if (banned) {
    throw guardViolation(`SQL 包含禁用关键字: ${banned[1]?.toUpperCase()}`);
  }
  if (LOCKING_CLAUSE.test(body)) {
    throw guardViolation('只读查询禁止加锁子句（FOR UPDATE / FOR SHARE）');
  }
  if (SELECT_STAR.test(body) || QUALIFIED_STAR.test(body)) {
    throw guardViolation('禁止 SELECT *，必须显式列出字段');
  }
  if (PRIVATE_SCHEMA.test(body)) {
    throw guardViolation('禁止访问 private schema');
  }
  collectPlaceholders(body);
}

function toValidDate(value: Date | string, field: 'from' | 'to'): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw guardViolation(`scope.${field} 不是合法时间`);
    }
    return value;
  }
  if (!isIsoWithTimezone(value)) {
    throw guardViolation(`scope.${field} 必须为 ISO 8601 带时区字符串`);
  }
  return new Date(value);
}

function isPositiveId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isPositiveIdList(value: unknown): value is readonly number[] {
  return Array.isArray(value) && value.length > 0 && value.every(isPositiveId);
}

function hasKeyScope(scope: QueryScope): boolean {
  return (
    isPositiveId(scope.driveId) ||
    isPositiveIdList(scope.driveIds) ||
    isPositiveId(scope.chargingProcessId) ||
    isPositiveIdList(scope.chargingProcessIds)
  );
}

/**
 * 校验 scope 声明：
 * 1. carId 必须为正整数；
 * 2. 查询 positions / charges / states 时，必须同时具备时间窗（from+to）或主键范围（driveId/chargingProcessId（s））；
 * 3. 时间序列表 SQL 必须显式带 car_id 过滤。
 */
export function assertScope(sql: string, scope: QueryScope): void {
  if (!Number.isInteger(scope.carId) || scope.carId <= 0) {
    throw guardViolation('scope.carId 必须为正整数');
  }

  const body = stripSqlComments(normalizeStatement(sql));

  if (CAR_SCOPED_TABLES.test(body) && !/\bcar_id\b/i.test(body)) {
    throw guardViolation('时间序列查询必须在 SQL 中显式包含 car_id 过滤条件');
  }

  if (scope.from !== undefined || scope.to !== undefined) {
    if (scope.from === undefined || scope.to === undefined) {
      throw guardViolation('时间窗必须同时声明 from 与 to');
    }
    const from = toValidDate(scope.from, 'from');
    const to = toValidDate(scope.to, 'to');
    if (from.getTime() > to.getTime()) {
      throw new AppError(ERROR_CODES.INVALID_RANGE, 'from 不能晚于 to', 400);
    }
  }

  if (STRICT_SCOPE_TABLES.test(body)) {
    const hasWindow = scope.from !== undefined && scope.to !== undefined;
    if (!hasWindow && !hasKeyScope(scope)) {
      throw guardViolation(
        'positions / charges / states 查询必须声明时间窗（from+to）或主键范围（driveId(s) / chargingProcessId(s)）',
      );
    }
  }
}

/** 参数绑定校验：占位符 $1..$n 必须连续，且与参数个数一致 */
export function assertParamBinding(sql: string, params: readonly unknown[]): void {
  const indexes = collectPlaceholders(stripSqlComments(normalizeStatement(sql)));
  const maxIndex = indexes.length > 0 ? indexes[indexes.length - 1] : 0;
  if (maxIndex !== params.length) {
    throw guardViolation(`SQL 占位符数量(${maxIndex})与参数个数(${params.length})不一致`);
  }
  for (let expected = 1; expected <= maxIndex; expected += 1) {
    if (indexes[expected - 1] !== expected) {
      throw guardViolation(`SQL 占位符必须从 $1 开始连续编号，缺少 $${expected}`);
    }
  }
}

export function assertRowLimit(maxRows: number): void {
  if (!Number.isInteger(maxRows) || maxRows < 1 || maxRows > MAX_RAW_ROWS) {
    throw guardViolation(`maxRows 必须在 1..${MAX_RAW_ROWS} 之间`);
  }
}
