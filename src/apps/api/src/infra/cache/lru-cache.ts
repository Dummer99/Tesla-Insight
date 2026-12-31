export interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

export interface TtlLruCacheOptions {
  maxEntries: number;
  defaultTtlMs: number;
  /** 可注入时钟，便于单测 */
  now?: () => number;
}

/**
 * 进程内 TTL + LRU 缓存（MVP 缓存实现，规范 §2.2 infra/cache）。
 * P1 可替换为 Redis，业务层只依赖 infra/cache 的统一出口。
 */
export class TtlLruCache<K, V> {
  private readonly entries = new Map<K, CacheEntry<V>>();
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;
  private readonly now: () => number;

  constructor(options: TtlLruCacheOptions) {
    if (!Number.isInteger(options.maxEntries) || options.maxEntries < 1) {
      throw new RangeError('maxEntries 必须为正整数');
    }
    if (!Number.isFinite(options.defaultTtlMs) || options.defaultTtlMs <= 0) {
      throw new RangeError('defaultTtlMs 必须为正数');
    }
    this.maxEntries = options.maxEntries;
    this.defaultTtlMs = options.defaultTtlMs;
    this.now = options.now ?? Date.now;
  }

  get(key: K): V | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    // 命中后移到队尾，维持 LRU 顺序
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: K, value: V, ttlMs?: number): void {
    const effectiveTtl = ttlMs ?? this.defaultTtlMs;
    if (!Number.isFinite(effectiveTtl) || effectiveTtl <= 0) {
      throw new RangeError('ttlMs 必须为正数');
    }
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt: this.now() + effectiveTtl });
    for (const oldestKey of this.entries.keys()) {
      if (this.entries.size <= this.maxEntries) break;
      this.entries.delete(oldestKey);
    }
  }

  delete(key: K): boolean {
    return this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
  }

  /** 当前未过期的 key 列表（用于按前缀失效） */
  keys(): K[] {
    const current = this.now();
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= current) this.entries.delete(key);
    }
    return [...this.entries.keys()];
  }

  /** 未过期条目数 */
  get size(): number {
    const current = this.now();
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= current) this.entries.delete(key);
    }
    return this.entries.size;
  }
}
