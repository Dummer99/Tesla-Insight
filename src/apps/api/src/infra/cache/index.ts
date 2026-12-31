import { TtlLruCache } from './lru-cache.js';
import { redisGetJson, redisInvalidatePrefix, redisSetJson } from './redis-store.js';

/** 缓存统一出口（规范 §5.8）：业务层不得直连 Redis 或自建 Map */
export interface CacheStore {
  get<T>(key: string): T | undefined;
  set<T>(key: string, value: T, ttlMs?: number): void;
  delete(key: string): boolean;
  /** 使所有以 prefix 开头的 key 失效（用于写操作后主动失效，如费用覆盖） */
  invalidatePrefix(prefix: string): number;
  clear(): void;
  /** 异步读取：先本地 LRU，再可选 Redis（未配置/失败时静默降级） */
  getAsync<T>(key: string): Promise<T | undefined>;
  /** 异步写入：本地 LRU + 可选 Redis */
  setAsync<T>(key: string, value: T, ttlMs: number): Promise<void>;
}

/** 缓存 TTL 表（规范 §5.8） */
export const CACHE_TTL_MS = {
  /** 车辆实时状态 */
  vehicleStatus: 30_000,
  /** 今日概览 */
  todayOverview: 60_000,
  /** 行程/充电列表 */
  list: 120_000,
  /** 行程详情与曲线（历史不可变） */
  detail: 30 * 60_000,
  /** 聚合统计（物化视图） */
  stats: 5 * 60_000,
  /** 周报/月报 */
  report: 30 * 60_000,
  /** 设置、地址字典 */
  settings: 10 * 60_000,
} as const;

/** 缓存 key 规范：insight:{module}:{entity}:{carId}:{...} */
export function buildCacheKey(
  module: string,
  entity: string,
  carId: number,
  ...parts: Array<string | number>
): string {
  return ['insight', module, entity, String(carId), ...parts.map(String)].join(':');
}

/** 供服务层使用的缓存读写开关（手工刷新时通过 x-bypass-cache 头跳过读缓存并回填） */
export interface CacheOptions {
  bypassCache?: boolean;
}

/** Redis 命中后回填本地 LRU 的较短 TTL（秒级兜底，写操作已主动失效本地与 Redis） */
const LOCAL_BACKFILL_TTL_MS = 60_000;

class AppCache implements CacheStore {
  private readonly inner = new TtlLruCache<string, unknown>({
    maxEntries: 1000,
    defaultTtlMs: 60_000,
  });

  get<T>(key: string): T | undefined {
    return this.inner.get(key) as T | undefined;
  }

  set<T>(key: string, value: T, ttlMs?: number): void {
    this.inner.set(key, value, ttlMs);
  }

  delete(key: string): boolean {
    return this.inner.delete(key);
  }

  invalidatePrefix(prefix: string): number {
    let removed = 0;
    for (const key of this.inner.keys()) {
      if (key.startsWith(prefix) && this.inner.delete(key)) removed += 1;
    }
    // Redis 失效异步执行（失败仅记日志，不阻塞业务写入）
    void redisInvalidatePrefix(prefix);
    return removed;
  }

  clear(): void {
    this.inner.clear();
    void redisInvalidatePrefix('insight:');
  }

  async getAsync<T>(key: string): Promise<T | undefined> {
    const local = this.get<T>(key);
    if (local !== undefined) return local;
    const remote = await redisGetJson<T>(key);
    if (remote !== undefined) this.set(key, remote, LOCAL_BACKFILL_TTL_MS);
    return remote;
  }

  async setAsync<T>(key: string, value: T, ttlMs: number): Promise<void> {
    this.set(key, value, ttlMs);
    await redisSetJson(key, value, ttlMs);
  }
}

export const cache: CacheStore = new AppCache();

/**
 * 读缓存包装：命中直接返回；未命中执行 loader 并写入（TTL 按 §5.8 表）。
 * bypass=true 时跳过读缓存、重新加载并回填（手工刷新语义）。
 * 缓存后端：本地 LRU + 可选 Redis（REDIS_URL，失败自动降级）。
 */
export async function cached<T>(
  key: string,
  ttlMs: number,
  bypass: boolean | undefined,
  loader: () => Promise<T>,
): Promise<T> {
  if (!bypass) {
    const hit = await cache.getAsync<T>(key);
    if (hit !== undefined) return hit;
  }
  const value = await loader();
  await cache.setAsync(key, value, ttlMs);
  return value;
}

/** 缓存后端状态（供同步/诊断展示，不暴露连接串） */
export {
  closeRedisCache,
  getRedisCacheStatus,
  probeRedisCache,
  type RedisProbeResult,
} from './redis-store.js';
export { TtlLruCache, type CacheEntry, type TtlLruCacheOptions } from './lru-cache.js';
