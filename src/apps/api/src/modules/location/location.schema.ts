import { z } from 'zod';

export const locationCarQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export const heatmapQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
});

export const stayPointNameBodySchema = z.object({
  carId: z.coerce.number().int().positive(),
  geofenceId: z.coerce.number().int().positive().nullable().optional(),
  name: z.string().trim().min(1).max(32),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  radiusM: z.coerce.number().int().min(10).max(5000).optional(),
});

export type LocationCarQueryInput = z.infer<typeof locationCarQuerySchema>;
export type StayPointNameBodyInput = z.infer<typeof stayPointNameBodySchema>;
export type HeatmapQueryInput = z.infer<typeof heatmapQuerySchema>;
