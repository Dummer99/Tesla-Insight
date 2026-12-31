import { z } from 'zod';

export const batteryQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export const batteryProfileBodySchema = z.object({
  nominalRatedRangeKm: z.coerce.number().positive().max(2000).nullable().optional(),
  usableKwhNew: z.coerce.number().positive().max(300).nullable().optional(),
  note: z.string().trim().max(255).nullable().optional(),
});

export type BatteryQueryInput = z.infer<typeof batteryQuerySchema>;
export type BatteryProfileBodyInput = z.infer<typeof batteryProfileBodySchema>;
