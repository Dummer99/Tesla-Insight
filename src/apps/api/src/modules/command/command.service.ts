import {
  ERROR_CODES,
  type CommandCatalogResponse,
  type CommandExecuteRequest,
  type CommandExecuteResponse,
  type CommandLogItem,
  type CommandLogsResponse,
  type CommandLogResult,
  type RemoteCommandName,
} from '@tesla-insight/shared';
import { z } from 'zod';
import { AppError } from '../../common/errors/index.js';
import { toIsoOrNull } from '../../common/utils/index.js';
import { getConfig } from '../../config/env.js';
import { logger } from '../../infra/logger/index.js';
import {
  createTeslaMateApiClient,
  type TeslaMateApiClient,
} from '../../infra/teslamate-api/index.js';
import { hasPermission } from '../../middlewares/permission.js';
import * as commandRepository from './command.repository.js';
import {
  COMMAND_CATALOG,
  getCommandSpec,
  permissionCodeForCommand,
  type CommandExecuteContext,
  type CommandLogEntry,
} from './command.types.js';

/** 幂等去重窗口（规范 §5.10：30s） */
const IDEMPOTENCY_TTL_MS = 30_000;

interface IdempotencyEntry {
  expiresAt: number;
}

/** 进程内幂等表：key = carId:command:idempotencyKey → 过期时间 */
const idempotencyStore = new Map<string, IdempotencyEntry>();

function reserveIdempotency(key: string, nowMs: number): boolean {
  for (const [storedKey, entry] of idempotencyStore) {
    if (entry.expiresAt <= nowMs) idempotencyStore.delete(storedKey);
  }
  if (idempotencyStore.has(key)) return false;
  idempotencyStore.set(key, { expiresAt: nowMs + IDEMPOTENCY_TTL_MS });
  return true;
}

/** 测试辅助：清空幂等表 */
export function resetIdempotencyStoreForTest(): void {
  idempotencyStore.clear();
}

const chargeLimitParamsSchema = z.object({
  limit: z.coerce.number().int().min(50).max(100),
});

/** 命令参数校验与归一化：目前仅 set_charge_limit 携带参数（limit 50–100），其余命令不允许参数 */
export function normalizeCommandParams(
  command: RemoteCommandName,
  params: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const raw = params ?? {};
  if (command === 'set_charge_limit') {
    const parsed = chargeLimitParamsSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        'set_charge_limit 需要 limit（50–100 的整数）',
        400,
        {
          issues: parsed.error.issues,
        },
      );
    }
    return { limit: parsed.data.limit };
  }
  if (Object.keys(raw).length > 0) {
    throw new AppError(ERROR_CODES.VALIDATION_ERROR, `${command} 不接受参数`, 400);
  }
  return {};
}

export interface CommandDeps {
  client?: Pick<TeslaMateApiClient, 'sendCommand' | 'getVehicleStatus'>;
  audit?: (entry: CommandLogEntry) => Promise<void>;
  featureEnabled?: boolean;
  now?: () => number;
}

interface ResolvedCommandDeps {
  getClient: () => Pick<TeslaMateApiClient, 'sendCommand' | 'getVehicleStatus'>;
  audit: (entry: CommandLogEntry) => Promise<void>;
  featureEnabled: boolean;
  now: () => number;
}

/** 延迟构造上游客户端：参数/权限/开关校验阶段不要求 TeslaMate API 已配置 */
function resolveDeps(override?: CommandDeps): ResolvedCommandDeps {
  let client: Pick<TeslaMateApiClient, 'sendCommand' | 'getVehicleStatus'> | null =
    override?.client ?? null;
  return {
    getClient: () => {
      if (!client) client = createTeslaMateApiClient();
      return client;
    },
    audit:
      override?.audit ??
      (async (entry) => {
        await commandRepository.insertCommandLog(entry);
      }),
    featureEnabled: override?.featureEnabled ?? getConfig().FEATURE_REMOTE_COMMAND,
    now: override?.now ?? (() => Date.now()),
  };
}

export function getCommandCatalog(): CommandCatalogResponse {
  return { enabled: getConfig().FEATURE_REMOTE_COMMAND, commands: [...COMMAND_CATALOG] };
}

function classifyAuditResult(error: unknown): { result: CommandLogResult; errorCode: string } {
  if (error instanceof AppError) {
    if (
      error.code === ERROR_CODES.REMOTE_COMMAND_DISABLED ||
      error.code === ERROR_CODES.FORBIDDEN ||
      error.code === ERROR_CODES.VALIDATION_ERROR ||
      error.code === ERROR_CODES.CONFLICT
    ) {
      return { result: 'rejected', errorCode: error.code };
    }
    if (error.details.reason === 'timeout') {
      return { result: 'timeout', errorCode: error.code };
    }
    return { result: 'failed', errorCode: error.code };
  }
  return { result: 'failed', errorCode: ERROR_CODES.INTERNAL_ERROR };
}

/**
 * 执行远程命令（规范 §5.10）：白名单 → 参数校验 → 权限码 → 能力开关 → 幂等去重 → 危险命令状态校验 →
 * 调用 TeslaMate API（30s 超时）→ 尝试结果一律写入 app.command_logs 审计。
 */
export async function executeCommand(
  carId: number,
  body: CommandExecuteRequest,
  context: CommandExecuteContext,
  depsOverride?: Partial<CommandDeps>,
): Promise<CommandExecuteResponse> {
  const resolved = resolveDeps(depsOverride);
  const startedAt = resolved.now();
  let auditResult: CommandLogResult = 'failed';
  let errorCode: string | null = null;
  let auditParams: Record<string, unknown> | null = body.params ?? null;

  try {
    const spec = getCommandSpec(body.command);
    if (!spec) {
      throw new AppError(
        ERROR_CODES.VALIDATION_ERROR,
        `不支持的命令: ${String(body.command)}`,
        400,
      );
    }

    const normalizedParams = normalizeCommandParams(body.command, body.params);
    auditParams = normalizedParams;

    const permissionCode = permissionCodeForCommand(body.command);
    if (
      !hasPermission({ userId: context.actor, permissions: context.permissions }, permissionCode)
    ) {
      throw new AppError(ERROR_CODES.FORBIDDEN, `缺少权限: ${permissionCode}`, 403, {
        permission: permissionCode,
      });
    }

    if (!resolved.featureEnabled) {
      throw new AppError(
        ERROR_CODES.REMOTE_COMMAND_DISABLED,
        '远程命令能力未开启（FEATURE_REMOTE_COMMAND=false）',
        403,
      );
    }

    if (body.idempotencyKey) {
      const key = `${carId}:${body.command}:${body.idempotencyKey}`;
      if (!reserveIdempotency(key, resolved.now())) {
        throw new AppError(ERROR_CODES.CONFLICT, '重复的命令请求（30 秒内相同幂等键）', 409, {
          idempotencyKey: body.idempotencyKey,
        });
      }
    }

    let preState: Record<string, unknown> | null = null;
    if (spec.requiresStateCheck) {
      // 危险命令：执行前读取车辆当前状态并随审计留存（如 unlock 前记录 isLocked）
      preState = await resolved.getClient().getVehicleStatus(carId);
      auditParams = { ...normalizedParams, preState };
    }

    const upstream = await resolved.getClient().sendCommand(carId, body.command, normalizedParams);
    auditResult = 'success';

    return {
      requestId: context.requestId,
      carId,
      command: body.command,
      result: 'success',
      durationMs: Math.max(0, resolved.now() - startedAt),
      upstream,
    };
  } catch (error) {
    const classified = classifyAuditResult(error);
    auditResult = classified.result;
    errorCode = classified.errorCode;
    throw error;
  } finally {
    const entry: CommandLogEntry = {
      requestId: context.requestId,
      carId,
      command: body.command,
      params: auditParams,
      result: auditResult,
      errorCode,
      durationMs: Math.max(0, resolved.now() - startedAt),
      actor: context.actor,
      sourceIp: context.sourceIp,
    };
    try {
      await resolved.audit(entry);
    } catch (auditError) {
      // 审计失败不覆盖原始业务错误，但必须留日志
      logger.error({ err: auditError, requestId: context.requestId }, 'command audit write failed');
    }
  }
}

export async function listCommandLogs(carId: number, limit: number): Promise<CommandLogsResponse> {
  const rows: commandRepository.CommandLogRow[] = await commandRepository.listCommandLogs(
    carId,
    limit,
  );
  const items: CommandLogItem[] = rows.map((row) => ({
    id: row.id,
    requestId: row.requestId,
    carId: row.carId,
    command: row.command,
    params:
      row.params !== null && typeof row.params === 'object'
        ? (row.params as Record<string, unknown>)
        : null,
    result: row.result as CommandLogResult,
    errorCode: row.errorCode,
    durationMs: row.durationMs,
    actor: row.actor,
    sourceIp: row.sourceIp,
    createdAt: toIsoOrNull(row.createdAt) ?? new Date(0).toISOString(),
  }));
  return { items };
}
