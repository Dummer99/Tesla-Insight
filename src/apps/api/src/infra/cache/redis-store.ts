import { createClient } from 'redis';
import { getConfig } from '../../config/env.js';
import { logger } from '../logger/index.js';

/**
 * 可选 Redis 缓存后端（ADR-0015）：
 * - 仅当环境变量 REDIS_URL 配置时启用；未配置/不可达时静默降级为进程内 LRU；
 * - 连接失败后 30 秒内不再重试，避免每请求等待连接超时；
 * - 业务层仍只通过 infra/cache 的 `cache` / `cached()` 访问，不直接依赖 Redis。
 */

export type RedisCacheClient = ReturnType<typeof createClient>;

let client: RedisCacheClient | null = null;
let connecting: Promise<RedisCacheClient | null> | null = null;
let retryAfterMs = 0;

function readRedisUrl(): string | null {
  try {
    const config = getConfig();
    // 单测环境禁用外部 Redis 连接，保证测试确定性（集成验证由本地/真实服务单独进行）
    if (config.NODE_ENV === 'test') return null;
    return config.REDIS_URL ?? null;
  } catch {
    return null;
  }
}

function redisHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'redis';
  }
}

async function connect(): Promise<RedisCacheClient | null> {
  const url = readRedisUrl();
  if (!url || Date.now() < retryAfterMs) return null;
  if (client?.isReady) return client;
  if (connecting) return connecting;

  connecting = (async () => {
    let candidate: RedisCacheClient | null = null;
    try {
      candidate = createClient({
        url,
        socket: {
          connectTimeout: 3_000,
          reconnectStrategy: (retries) =>
            retries > 2 ? false : Math.min(200 * (retries + 1), 800),
        },
      });
      candidate.on('error', (error: Error) => {
        logger.warn({ err: error }, 'redis cache error');
      });
      await candidate.connect();
      client = candidate;
      logger.info({ host: redisHost(url) }, 'redis cache connected');
      return client;
    } catch (error) {
      logger.warn({ err: error }, 'redis cache unavailable, fallback to memory LRU');
      if (candidate) {
        try {
          await candidate.disconnect();
        } catch {
          // ignore
        }
      }
      client = null;
      retryAfterMs = Date.now() + 30_000;
      return null;
    } finally {
      connecting = null;
    }
  })();
  return connecting;
}

export async function getRedisCacheClient(): Promise<RedisCacheClient | null> {
  return connect();
}

export function getRedisCacheStatus(): { configured: boolean; ready: boolean } {
  return { configured: Boolean(readRedisUrl()), ready: Boolean(client?.isReady) };
}

export interface RedisProbeResult {
  configured: boolean;
  connected: boolean;
  host: string | null;
  latencyMs: number | null;
  error: string | null;
}

/** 实时探活：配置了 REDIS_URL 时尝试连接并 PING（结果用于设置页连接状态，不返回凭据） */
export async function probeRedisCache(): Promise<RedisProbeResult> {
  const url = readRedisUrl();
  if (!url) {
    return { configured: false, connected: false, host: null, latencyMs: null, error: null };
  }
  const host = redisHost(url);
  const startedAt = Date.now();
  try {
    const connection = await connect();
    if (!connection) {
      return {
        configured: true,
        connected: false,
        host,
        latencyMs: null,
        error: 'Redis 不可用，已降级为进程内 LRU',
      };
    }
    await connection.ping();
    return {
      configured: true,
      connected: true,
      host,
      latencyMs: Date.now() - startedAt,
      error: null,
    };
  } catch (error) {
    logger.warn({ err: error }, 'redis cache ping failed');
    return {
      configured: true,
      connected: false,
      host,
      latencyMs: null,
      error: 'Redis PING 失败，已降级为进程内 LRU',
    };
  }
}

export async function redisGetJson<T>(key: string): Promise<T | undefined> {
  const connection = await connect();
  if (!connection) return undefined;
  try {
    const raw = await connection.get(key);
    if (raw === null) return undefined;
    return JSON.parse(raw) as T;
  } catch (error) {
    logger.warn({ err: error }, 'redis cache get failed');
    return undefined;
  }
}

export async function redisSetJson(key: string, value: unknown, ttlMs: number): Promise<void> {
  const connection = await connect();
  if (!connection) return;
  try {
    await connection.set(key, JSON.stringify(value), { PX: Math.max(1, Math.round(ttlMs)) });
  } catch (error) {
    logger.warn({ err: error }, 'redis cache set failed');
  }
}

export async function redisInvalidatePrefix(prefix: string): Promise<void> {
  const connection = await connect();
  if (!connection) return;
  try {
    let cursor = '0';
    do {
      const reply = await connection.scan(cursor, { MATCH: `${prefix}*`, COUNT: 200 });
      cursor = String(reply.cursor);
      if (reply.keys.length > 0) await connection.del(reply.keys);
    } while (cursor !== '0');
  } catch (error) {
    logger.warn({ err: error }, 'redis cache invalidate failed');
  }
}

export async function closeRedisCache(): Promise<void> {
  if (!client) return;
  const current = client;
  client = null;
  try {
    await current.quit();
  } catch {
    try {
      await current.disconnect();
    } catch {
      // ignore
    }
  }
}
