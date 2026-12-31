import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'prisma/config';

/**
 * Prisma 7 配置（Prisma CLI 在 apps/api 目录执行）。
 * 连接串通过环境变量 DATABASE_URL 注入；优先读取代码根 src/.env（若存在），
 * 占位符仅用于无需连接数据库的 validate / generate。
 */
const envCandidates = [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')];
for (const candidate of envCandidates) {
  if (existsSync(candidate)) process.loadEnvFile(candidate);
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url:
      process.env.DATABASE_URL ??
      'postgresql://tesla_app:change_me@localhost:5432/teslamate?schema=app',
  },
});
