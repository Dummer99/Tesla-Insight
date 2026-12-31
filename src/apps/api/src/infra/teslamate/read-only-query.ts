import { ERROR_CODES, MAX_RAW_ROWS } from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import { logger } from '../logger/index.js';
import { getTeslaMatePool } from './pool.js';
import {
  assertParamBinding,
  assertReadOnlySql,
  assertRowLimit,
  assertScope,
  type QueryKind,
  type QueryScope,
  type ReadOnlyQueryOptions,
} from './sql-guard.js';

/**
 * TeslaMate 只读查询统一出口（规范 §5.4.2）。
 * 执行前依次校验：只读 SQL → scope 范围 → 参数绑定 → 行数上限；
 * 执行时由连接池保证 statement_timeout 与会话级只读。
 */
export async function readOnlyQuery<Row extends object = Record<string, unknown>>(
  sql: string,
  params: readonly unknown[],
  scope: QueryScope,
  options: ReadOnlyQueryOptions = {},
): Promise<Row[]> {
  assertReadOnlySql(sql);
  assertScope(sql, scope);
  assertParamBinding(sql, params);

  const kind: QueryKind = options.kind ?? 'interactive';
  const maxRows = options.maxRows ?? MAX_RAW_ROWS;
  assertRowLimit(maxRows);

  try {
    const result = await getTeslaMatePool(kind).query({ text: sql, values: [...params] });
    const rows = result.rows as Row[];
    if (rows.length > maxRows) {
      throw new AppError(
        ERROR_CODES.QUERY_GUARD_VIOLATION,
        `查询返回 ${rows.length} 行，超过上限 ${maxRows}；请改用聚合或降采样`,
        500,
      );
    }
    return rows;
  } catch (error) {
    if (error instanceof AppError) throw error;

    const pgError = error as { code?: string; message?: string };
    if (pgError.code === '57014') {
      logger.warn({ kind }, 'teslamate query statement_timeout');
      throw new AppError(ERROR_CODES.INTERNAL_ERROR, '数据查询超时', 500, { kind });
    }
    logger.error({ err: error, pgCode: pgError.code, kind }, 'teslamate query failed');
    throw new AppError(ERROR_CODES.INTERNAL_ERROR, '数据查询失败', 500);
  }
}
