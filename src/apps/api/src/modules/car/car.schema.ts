import { z } from 'zod';

export const carIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CarIdParams = z.infer<typeof carIdParamsSchema>;
