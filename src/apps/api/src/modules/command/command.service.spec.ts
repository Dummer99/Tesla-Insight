import { beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../../common/errors/index.js';
import {
  executeCommand,
  normalizeCommandParams,
  resetIdempotencyStoreForTest,
  type CommandDeps,
} from './command.service.js';
import type { CommandExecuteContext, CommandLogEntry } from './command.types.js';

interface FakeCalls {
  send: Array<{ carId: number; command: string; params: Record<string, unknown> }>;
  status: number;
}

function makeDeps(overrides: Partial<CommandDeps> = {}): {
  deps: Partial<CommandDeps>;
  calls: FakeCalls;
  audits: CommandLogEntry[];
} {
  const calls: FakeCalls = { send: [], status: 0 };
  const audits: CommandLogEntry[] = [];
  const deps: Partial<CommandDeps> = {
    client: {
      async getVehicleStatus() {
        calls.status += 1;
        return { state: 'online', locked: true };
      },
      async sendCommand(carId: number, command: string, params: Record<string, unknown>) {
        calls.send.push({ carId, command, params });
        return { result: true };
      },
    },
    audit: async (entry: CommandLogEntry) => {
      audits.push(entry);
    },
    featureEnabled: true,
    now: () => 1_000_000,
    ...overrides,
  };
  return { deps, calls, audits };
}

const context: CommandExecuteContext = {
  requestId: 'req-1',
  actor: 'local',
  sourceIp: '127.0.0.1',
  permissions: ['*'],
};

describe('normalizeCommandParams', () => {
  it('validates set_charge_limit limit range', () => {
    expect(normalizeCommandParams('set_charge_limit', { limit: 80 })).toEqual({ limit: 80 });
    expect(() => normalizeCommandParams('set_charge_limit', { limit: 120 })).toThrow(AppError);
    expect(() => normalizeCommandParams('set_charge_limit', undefined)).toThrow(AppError);
  });

  it('rejects params for parameterless commands', () => {
    expect(normalizeCommandParams('lock', undefined)).toEqual({});
    expect(normalizeCommandParams('climate_on', {})).toEqual({});
    expect(() => normalizeCommandParams('lock', { foo: 1 })).toThrow(AppError);
  });
});

describe('executeCommand', () => {
  beforeEach(() => {
    resetIdempotencyStoreForTest();
  });

  it('rejects when feature flag is disabled and audits the rejection', async () => {
    const { deps, calls, audits } = makeDeps({ featureEnabled: false });
    await expect(executeCommand(1, { command: 'lock' }, context, deps)).rejects.toMatchObject({
      code: 'REMOTE_COMMAND_DISABLED',
      httpStatus: 403,
    });
    expect(calls.send).toHaveLength(0);
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ result: 'rejected', errorCode: 'REMOTE_COMMAND_DISABLED' });
  });

  it('does not require upstream client construction when feature disabled', async () => {
    const audits: CommandLogEntry[] = [];
    await expect(
      executeCommand(1, { command: 'lock' }, context, {
        audit: async (entry) => {
          audits.push(entry);
        },
        featureEnabled: false,
        now: () => 1_000_000,
      }),
    ).rejects.toMatchObject({ code: 'REMOTE_COMMAND_DISABLED' });
    expect(audits[0]).toMatchObject({ result: 'rejected', errorCode: 'REMOTE_COMMAND_DISABLED' });
  });

  it('requires the dangerous command specific permission code', async () => {
    const { deps, audits } = makeDeps();
    await expect(
      executeCommand(
        1,
        { command: 'unlock' },
        { ...context, permissions: ['command:execute'] },
        deps,
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(audits[0]).toMatchObject({ result: 'rejected', errorCode: 'FORBIDDEN' });
  });

  it('executes a normal command and writes a success audit', async () => {
    const { deps, calls, audits } = makeDeps();
    const result = await executeCommand(1, { command: 'lock' }, context, deps);
    expect(result).toMatchObject({ carId: 1, command: 'lock', result: 'success' });
    expect(calls.send).toEqual([{ carId: 1, command: 'lock', params: {} }]);
    expect(audits[0]).toMatchObject({
      requestId: 'req-1',
      result: 'success',
      errorCode: null,
      actor: 'local',
      sourceIp: '127.0.0.1',
    });
  });

  it('records vehicle pre-state for dangerous commands', async () => {
    const { deps, calls, audits } = makeDeps();
    const result = await executeCommand(
      1,
      { command: 'unlock' },
      { ...context, permissions: ['command:unlock'] },
      deps,
    );
    expect(result.result).toBe('success');
    expect(calls.status).toBe(1);
    expect(audits[0]?.params).toMatchObject({ preState: { state: 'online', locked: true } });
  });

  it('dedupes repeated idempotency keys within 30 seconds', async () => {
    const { deps, calls, audits } = makeDeps();
    await executeCommand(1, { command: 'lock', idempotencyKey: 'key-abc-1' }, context, deps);
    await expect(
      executeCommand(1, { command: 'lock', idempotencyKey: 'key-abc-1' }, context, deps),
    ).rejects.toMatchObject({ code: 'CONFLICT', httpStatus: 409 });
    expect(calls.send).toHaveLength(1);
    expect(audits.map((entry) => entry.result)).toEqual(['success', 'rejected']);
  });

  it('marks timeout failures in audit', async () => {
    const { deps, audits } = makeDeps({
      client: {
        async getVehicleStatus() {
          return {};
        },
        async sendCommand() {
          throw new AppError('UPSTREAM_UNAVAILABLE', 'TeslaMate API 请求超时', 502, {
            reason: 'timeout',
          });
        },
      },
    });
    await expect(executeCommand(1, { command: 'lock' }, context, deps)).rejects.toMatchObject({
      code: 'UPSTREAM_UNAVAILABLE',
    });
    expect(audits[0]).toMatchObject({ result: 'timeout', errorCode: 'UPSTREAM_UNAVAILABLE' });
  });

  it('rejects invalid params with VALIDATION_ERROR', async () => {
    const { deps, audits } = makeDeps();
    await expect(
      executeCommand(1, { command: 'set_charge_limit', params: { limit: 10 } }, context, deps),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(audits[0]).toMatchObject({ result: 'rejected', errorCode: 'VALIDATION_ERROR' });
  });
});
