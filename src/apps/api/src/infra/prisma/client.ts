import { PrismaPg } from '@prisma/adapter-pg';
import { ERROR_CODES } from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import { getConfig } from '../../config/env.js';
import { PrismaClient } from '../../generated/prisma/client.js';

/**
 * app schema 的 Prisma 客户端（规范 §5.4.4）：
 * - 只通过本模块暴露 client，Repository 封装查询；
 * - 只映射 app schema（prisma/schema.prisma 由 check-schema 门禁校验）；
 * - 禁止通过本客户端映射或访问 TeslaMate 的 public / private 表。
 */
let client: PrismaClient | null = null;

export function getPrisma(): PrismaClient {
  if (client) return client;

  const databaseUrl = getConfig().DATABASE_URL;
  if (!databaseUrl) {
    throw new AppError(ERROR_CODES.INTERNAL_ERROR, 'DATABASE_URL 未配置', 500);
  }

  const adapter = new PrismaPg({ connectionString: databaseUrl });
  client = new PrismaClient({ adapter });
  return client;
}

export async function disconnectPrisma(): Promise<void> {
  if (!client) return;
  const current = client;
  client = null;
  await current.$disconnect();
}
