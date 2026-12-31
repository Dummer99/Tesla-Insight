import pg from 'pg';
import { ERROR_CODES, QUERY_TIMEOUT_MS } from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import { getConfig } from '../../config/env.js';
import { logger } from '../logger/index.js';
import type { QueryKind } from './sql-guard.js';

const { Pool } = pg;

/**
 * 确保只读 DSN 带 default_transaction_read_only=on（规范 §5.4.1）。
 * 即使业务代码出 bug，数据库会话层面也会拒绝任何写操作。
 */
export function ensureReadOnlyDsn(dsn: string): string {
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'TESLAMATE_DSN 不是合法的连接串', 500);
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'TESLAMATE_DSN 必须为 postgresql 连接串', 500);
  }
  const options = url.searchParams.get('options') ?? '';
  if (/default_transaction_read_only\s*=\s*on/i.test(options)) {
    return dsn;
  }
  url.searchParams.set('options', `${options} -c default_transaction_read_only=on`.trim());
  return url.toString();
}

const QUERY_NETWORK_GRACE_MS = 30_000;

const pools = new Map<QueryKind, pg.Pool>();

/** 获取 TeslaMate 只读连接池（按查询类型区分 statement_timeout：交互 3s / 报表 10s） */
export function getTeslaMatePool(kind: QueryKind): pg.Pool {
  const existing = pools.get(kind);
  if (existing) return existing;

  const dsn = getConfig().TESLAMATE_DSN;
  if (!dsn) {
    throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'TESLAMATE_DSN 未配置', 500);
  }

  const timeoutMs = QUERY_TIMEOUT_MS[kind];
  const pool = new Pool({
    connectionString: ensureReadOnlyDsn(dsn),
    // 概览页存在并发 fan-out（~17 条查询），且远程链路单次 RTT 可达数百毫秒：
    // 交互池放宽到 12 个连接、等待连接上限 20s，避免排队误报连接超时；服务端 statement_timeout 不变
    max: kind === 'report' ? 4 : 12,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 20_000,
    keepAlive: true,
    // 服务端 statement_timeout 遵循治理规范（交互 3s / 报表 10s）；
    // 客户端 query_timeout 额外放宽，仅兜底“连接挂死”，避免远程链路抖动误伤（实测远端 RTT 波动可达 2s+）
    statement_timeout: timeoutMs,
    query_timeout: timeoutMs + QUERY_NETWORK_GRACE_MS,
    application_name: 'tesla-insight-api',
  });
  pool.on('error', (error) => {
    logger.error({ err: error }, 'teslamate pool error');
  });
  pools.set(kind, pool);
  return pool;
}

export async function closeTeslaMatePools(): Promise<void> {
  const closing = [...pools.values()].map((pool) => pool.end());
  pools.clear();
  await Promise.allSettled(closing);
}
