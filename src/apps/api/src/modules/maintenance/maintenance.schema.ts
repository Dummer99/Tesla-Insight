import { z } from 'zod';

export const maintenanceListQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export const maintenanceParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const maintenanceBodySchema = z.object({
  type: z.enum(['maintenance', 'insurance', 'inspection', 'other']),
  title: z.string().trim().min(1).max(128),
  odometerKm: z.coerce.number().min(0).max(2_000_000).nullable().optional(),
  performedAt: z.iso.datetime({ offset: true }).nullable().optional(),
  dueAt: z.iso.datetime({ offset: true }).nullable().optional(),
  dueOdometerKm: z.coerce.number().min(0).max(2_000_000).nullable().optional(),
  costYuan: z.coerce.number().min(0).max(100_000_000).nullable().optional(),
  note: z.string().trim().max(255).nullable().optional(),
});

export type MaintenanceListQueryInput = z.infer<typeof maintenanceListQuerySchema>;
export type MaintenanceParamsInput = z.infer<typeof maintenanceParamsSchema>;
export type MaintenanceBodyInput = z.infer<typeof maintenanceBodySchema>;
