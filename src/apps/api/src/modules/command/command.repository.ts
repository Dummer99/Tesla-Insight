import type { Prisma } from '../../generated/prisma/client.js';
import { getPrisma } from '../../infra/prisma/index.js';
import type { CommandLogEntry } from './command.types.js';

/** app.command_logs（本项目自建表，可读写） */
export async function insertCommandLog(entry: CommandLogEntry) {
  return getPrisma().commandLog.create({
    data: {
      requestId: entry.requestId,
      carId: entry.carId,
      command: entry.command,
      params: (entry.params ?? undefined) as Prisma.InputJsonValue | undefined,
      result: entry.result,
      errorCode: entry.errorCode,
      durationMs: entry.durationMs,
      actor: entry.actor,
      sourceIp: entry.sourceIp,
    },
  });
}

export async function listCommandLogs(carId: number, limit: number) {
  return getPrisma().commandLog.findMany({
    where: { carId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit,
  });
}

export interface CommandLogRow {
  id: number;
  requestId: string;
  carId: number;
  command: string;
  params: unknown;
  result: string;
  errorCode: string | null;
  durationMs: number | null;
  actor: string;
  sourceIp: string | null;
  createdAt: Date;
}
