import { z } from 'zod';

export const overviewQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
  /** 业务日（Asia/Shanghai），YYYY-MM-DD；缺省为今天 */
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date 格式应为 YYYY-MM-DD')
    .optional(),
});

export type OverviewQueryInput = z.infer<typeof overviewQuerySchema>;

export const reportQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
  period: z.enum(['week', 'month', 'year']),
  /** 锚定日 YYYY-MM-DD（Asia/Shanghai），缺省为今天 */
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date 格式应为 YYYY-MM-DD')
    .optional(),
});

export const trendQuerySchema = z
  .object({
    carId: z.coerce.number().int().positive(),
    granularity: z.enum(['day', 'week', 'month']).default('day'),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
  })
  .superRefine((value, ctx) => {
    if ((value.from === undefined) !== (value.to === undefined)) {
      ctx.addIssue({
        code: 'custom',
        message: 'from 与 to 必须同时提供或同时省略',
        path: ['from'],
      });
    }
  });

export const exportQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
  from: z.iso.datetime({ offset: true }),
  to: z.iso.datetime({ offset: true }),
});

export type ReportQueryInput = z.infer<typeof reportQuerySchema>;
export type TrendQueryInput = z.infer<typeof trendQuerySchema>;
export type ExportQueryInput = z.infer<typeof exportQuerySchema>;
