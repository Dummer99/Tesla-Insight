import { z } from 'zod';
import { ALERT_RULE_CODES } from './alert.types.js';

export const alertListQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const alertEvaluateQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export const alertAckParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const alertAckQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export const alertRuleParamsSchema = z.object({
  code: z.enum(ALERT_RULE_CODES as [string, ...string[]]),
});

export const alertRuleBodySchema = z.object({
  enabled: z.boolean().optional(),
  threshold: z.record(z.string(), z.number().finite()).optional(),
  channels: z.array(z.enum(['in_app', 'feishu', 'wecom'])).optional(),
});

export type AlertListQueryInput = z.infer<typeof alertListQuerySchema>;
export type AlertEvaluateQueryInput = z.infer<typeof alertEvaluateQuerySchema>;
export type AlertAckParamsInput = z.infer<typeof alertAckParamsSchema>;
export type AlertAckQueryInput = z.infer<typeof alertAckQuerySchema>;
export type AlertRuleParamsInput = z.infer<typeof alertRuleParamsSchema>;
export type AlertRuleBodyInput = z.infer<typeof alertRuleBodySchema>;
