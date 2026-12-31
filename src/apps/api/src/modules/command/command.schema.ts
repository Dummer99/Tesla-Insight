import { z } from 'zod';

export const commandExecuteParamsSchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export const commandExecuteBodySchema = z.object({
  command: z.enum([
    'lock',
    'unlock',
    'climate_on',
    'climate_off',
    'set_charge_limit',
    'start_charging',
    'stop_charging',
    'flash',
    'honk',
  ]),
  params: z.record(z.string(), z.unknown()).optional(),
  /** 幂等键：同一 (carId, command, key) 30 秒内重复提交返回 409 CONFLICT */
  idempotencyKey: z.string().trim().min(4).max(64).optional(),
});

export const commandCarQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export const commandLogsQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CommandExecuteParamsInput = z.infer<typeof commandExecuteParamsSchema>;
export type CommandExecuteBodyInput = z.infer<typeof commandExecuteBodySchema>;
export type CommandLogsQueryInput = z.infer<typeof commandLogsQuerySchema>;
