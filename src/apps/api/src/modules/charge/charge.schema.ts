import { z } from 'zod';
import { paginationQuerySchema, timeRangeQuerySchema } from '../../common/http/index.js';

export const chargeListQuerySchema = z.object({
  ...paginationQuerySchema.shape,
  ...timeRangeQuerySchema.shape,
  carId: z.coerce.number().int().positive(),
  q: z.string().trim().min(1).max(40).optional(),
});

export const chargeAnalysisQuerySchema = z.object({
  ...timeRangeQuerySchema.shape,
  carId: z.coerce.number().int().positive(),
});

export const chargeIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const carIdQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export type ChargeListQueryInput = z.infer<typeof chargeListQuerySchema>;
export type ChargeAnalysisQueryInput = z.infer<typeof chargeAnalysisQuerySchema>;
export type ChargeIdParamsInput = z.infer<typeof chargeIdParamsSchema>;
export type CarIdQueryInput = z.infer<typeof carIdQuerySchema>;
