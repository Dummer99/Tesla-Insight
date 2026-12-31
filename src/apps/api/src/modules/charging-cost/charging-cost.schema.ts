import { z } from 'zod';

export const chargeIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const costOverrideBodySchema = z.object({
  carId: z.coerce.number().int().positive(),
  totalCost: z.coerce.number().min(0).max(1_000_000),
  unitPrice: z.coerce.number().min(0).max(1000).nullable().optional(),
  note: z.string().trim().max(255).nullable().optional(),
});

export const costStatusQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

/* ============================ 电价与围栏配置（ADR-0008） ============================ */

export const geofenceParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const geofenceBodySchema = z.object({
  name: z.string().trim().min(1).max(64),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  radiusM: z.coerce.number().int().min(10).max(5000),
  costPerUnit: z.coerce.number().min(0).max(100).nullable().optional(),
  sessionFee: z.coerce.number().min(0).max(10_000).nullable().optional(),
});

export const touRateParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const touRateBodySchema = z
  .object({
    geofenceId: z.coerce.number().int().positive().nullable().optional(),
    hourStart: z.coerce.number().int().min(0).max(23),
    hourEnd: z.coerce.number().int().min(1).max(24),
    rate: z.coerce.number().min(0).max(100),
    weekdayMask: z.coerce.number().int().min(1).max(127).optional(),
    applyToDc: z.boolean().optional(),
    label: z.string().trim().max(16).nullable().optional(),
  })
  .refine((value) => value.hourEnd > value.hourStart, {
    error: '结束小时必须大于开始小时',
    path: ['hourEnd'],
  });

export const chargingSettingsBodySchema = z.object({
  defaultRate: z.coerce.number().min(0).max(100).nullable(),
});

export type ChargeIdParams = z.infer<typeof chargeIdParamsSchema>;
export type CostOverrideBody = z.infer<typeof costOverrideBodySchema>;
export type CostStatusQuery = z.infer<typeof costStatusQuerySchema>;
export type GeofenceParamsInput = z.infer<typeof geofenceParamsSchema>;
export type GeofenceBodyInput = z.infer<typeof geofenceBodySchema>;
export type TouRateParamsInput = z.infer<typeof touRateParamsSchema>;
export type TouRateBodyInput = z.infer<typeof touRateBodySchema>;
export type ChargingSettingsBodyInput = z.infer<typeof chargingSettingsBodySchema>;
