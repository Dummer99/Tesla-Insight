import pino, { type Logger } from 'pino';
import { getConfig } from '../../config/env.js';

/**
 * 统一日志出口（infra/logger）。业务代码禁止 console.log，一律使用本模块。
 * 敏感字段统一脱敏，避免 token / DSN 进入日志。
 */
export const logger: Logger = pino({
  level: getConfig().LOG_LEVEL,
  base: { service: 'tesla-insight-api' },
  redact: {
    paths: [
      'req.headers.authorization',
      'token',
      'dsn',
      'password',
      '*.token',
      '*.dsn',
      '*.password',
      '*.authorization',
    ],
    censor: '[REDACTED]',
  },
});

export type { Logger };
