import { z } from 'zod';

export const dataQualityQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export type DataQualityQueryInput = z.infer<typeof dataQualityQuerySchema>;
