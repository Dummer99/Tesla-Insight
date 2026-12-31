import { z } from 'zod';

export const syncQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export type SyncQueryInput = z.infer<typeof syncQuerySchema>;
