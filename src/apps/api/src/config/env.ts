import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

/**
 * 环境变量集中校验（架构原则 7：配置集中，禁止业务代码散落 process.env）。
 * 仅本目录允许读取 process.env（ESLint local/no-process-env-outside-config 强制）。
 */
const rawEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.string().min(1).optional(),
    TESLAMATE_DSN: z.string().min(1).optional(),
    TESLAMATE_API_URL: z.url().optional(),
    TESLAMATE_API_TOKEN: z.string().min(1).optional(),
    FEATURE_REMOTE_COMMAND: z.enum(['true', 'false']).optional(),
    FEISHU_WEBHOOK_URL: z.url().optional(),
    WECOM_WEBHOOK_URL: z.url().optional(),
    AMAP_WEB_KEY: z.string().min(1).optional(),
    AMAP_SECURITY_CODE: z.string().min(1).optional(),
    AUTH_USERNAME: z.string().min(1).max(64).optional(),
    AUTH_PASSWORD_HASH: z.string().min(1).optional(),
    AUTH_SESSION_SECRET: z.string().min(32).optional(),
    AUTH_SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(168),
    REDIS_URL: z.string().min(1).optional(),
    SYNC_REFRESH_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
    TRUST_PROXY: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    const partiallyConfigured = Boolean(
      value.AUTH_USERNAME || value.AUTH_PASSWORD_HASH || value.AUTH_SESSION_SECRET,
    );
    if (!partiallyConfigured) return;
    if (!value.AUTH_USERNAME) {
      ctx.addIssue({
        code: 'custom',
        message: '启用登录时必须配置 AUTH_USERNAME',
        path: ['AUTH_USERNAME'],
      });
    }
    if (!value.AUTH_PASSWORD_HASH) {
      ctx.addIssue({
        code: 'custom',
        message: '启用登录时必须配置 AUTH_PASSWORD_HASH',
        path: ['AUTH_PASSWORD_HASH'],
      });
    } else if (!/^scrypt\$[0-9a-f]{16,}\$[0-9a-f]{128}$/i.test(value.AUTH_PASSWORD_HASH)) {
      ctx.addIssue({
        code: 'custom',
        message:
          'AUTH_PASSWORD_HASH 格式非法（应形如 scrypt$<salt>$<hash>，用 pnpm auth:hash 生成）',
        path: ['AUTH_PASSWORD_HASH'],
      });
    }
    if (!value.AUTH_SESSION_SECRET || value.AUTH_SESSION_SECRET.length < 32) {
      ctx.addIssue({
        code: 'custom',
        message: '启用登录时必须配置至少 32 字符的 AUTH_SESSION_SECRET',
        path: ['AUTH_SESSION_SECRET'],
      });
    }
  });

export interface AppConfig {
  readonly NODE_ENV: 'development' | 'test' | 'production';
  readonly PORT: number;
  readonly LOG_LEVEL: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  readonly DATABASE_URL?: string;
  readonly TESLAMATE_DSN?: string;
  readonly TESLAMATE_API_URL?: string;
  readonly TESLAMATE_API_TOKEN?: string;
  readonly FEATURE_REMOTE_COMMAND: boolean;
  readonly FEISHU_WEBHOOK_URL?: string;
  readonly WECOM_WEBHOOK_URL?: string;
  readonly AMAP_WEB_KEY?: string;
  readonly AMAP_SECURITY_CODE?: string;
  readonly AUTH_USERNAME?: string;
  readonly AUTH_PASSWORD_HASH?: string;
  readonly AUTH_SESSION_SECRET?: string;
  readonly AUTH_SESSION_TTL_HOURS: number;
  readonly REDIS_URL?: string;
  readonly SYNC_REFRESH_INTERVAL_MINUTES: number;
  /** Express trust proxy 配置：默认仅信任同机回环代理；可填 false / true / 跳数 / 网段列表 */
  readonly TRUST_PROXY: boolean | number | string;
}

/** 解析 TRUST_PROXY：'loopback'（默认）| 'false' | 'true' | 跳数（1/2…）| Express 代理网段表达式 */
function parseTrustProxy(raw: string | undefined): boolean | number | string {
  const value = raw?.trim();
  if (!value) return 'loopback';
  if (value === 'false') return false;
  if (value === 'true') return true;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

let cachedConfig: AppConfig | null = null;
let envFilesLoaded = false;

/** 首次读取配置前加载 .env（cwd/.env 与代码根 src/.env）；已存在的环境变量优先，不会被覆盖 */
function loadEnvFilesOnce(): void {
  if (envFilesLoaded) return;
  envFilesLoaded = true;
  // 单测环境不读取本地 .env：避免开发者本机配置（如 AUTH_* / REDIS_URL）影响用例结果
  if (process.env.NODE_ENV === 'test') return;
  const candidates = [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')];
  for (const candidate of candidates) {
    if (existsSync(candidate)) process.loadEnvFile(candidate);
  }
}

export function getConfig(): AppConfig {
  if (cachedConfig) return cachedConfig;
  loadEnvFilesOnce();

  const parsed = rawEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`环境变量配置非法: ${problems}`);
  }

  const raw = parsed.data;
  const config: AppConfig = Object.freeze({
    NODE_ENV: raw.NODE_ENV,
    PORT: raw.PORT,
    LOG_LEVEL: raw.LOG_LEVEL,
    DATABASE_URL: raw.DATABASE_URL,
    TESLAMATE_DSN: raw.TESLAMATE_DSN,
    TESLAMATE_API_URL: raw.TESLAMATE_API_URL,
    TESLAMATE_API_TOKEN: raw.TESLAMATE_API_TOKEN,
    FEATURE_REMOTE_COMMAND: raw.FEATURE_REMOTE_COMMAND === 'true',
    FEISHU_WEBHOOK_URL: raw.FEISHU_WEBHOOK_URL,
    WECOM_WEBHOOK_URL: raw.WECOM_WEBHOOK_URL,
    AMAP_WEB_KEY: raw.AMAP_WEB_KEY,
    AMAP_SECURITY_CODE: raw.AMAP_SECURITY_CODE,
    AUTH_USERNAME: raw.AUTH_USERNAME,
    AUTH_PASSWORD_HASH: raw.AUTH_PASSWORD_HASH,
    AUTH_SESSION_SECRET: raw.AUTH_SESSION_SECRET,
    AUTH_SESSION_TTL_HOURS: raw.AUTH_SESSION_TTL_HOURS,
    REDIS_URL: raw.REDIS_URL,
    SYNC_REFRESH_INTERVAL_MINUTES: raw.SYNC_REFRESH_INTERVAL_MINUTES,
    TRUST_PROXY: parseTrustProxy(raw.TRUST_PROXY),
  });
  cachedConfig = config;
  return config;
}

/** 仅供测试重置缓存使用 */
export function resetConfigCache(): void {
  cachedConfig = null;
}
