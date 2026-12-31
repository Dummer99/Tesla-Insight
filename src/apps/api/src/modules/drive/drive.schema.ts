import { z } from 'zod';
import { paginationQuerySchema, timeRangeQuerySchema } from '../../common/http/index.js';

/** 行程列表查询（规范 §5.3：分页 + 时间范围 + 白名单排序） */
export const driveListQuerySchema = z.object({
  ...paginationQuerySchema.shape,
  ...timeRangeQuerySchema.shape,
  carId: z.coerce.number().int().positive(),
  sort: z
    .string()
    .regex(
      /^(startDate|distance|durationMin|speedMax):(asc|desc)$/,
      'sort 仅支持 startDate|distance|durationMin|speedMax',
    )
    .optional(),
  maxDistanceKm: z.coerce.number().positive().max(1000).optional(),
  tag: z.string().trim().min(1).max(16).optional(),
  q: z.string().trim().min(1).max(40).optional(),
});

export const driveIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const carIdQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
});

export const driveAnnotationBodySchema = z.object({
  carId: z.coerce.number().int().positive(),
  tags: z.array(z.string().trim().min(1).max(16)).max(8),
  note: z.string().trim().max(255).nullable().optional(),
});

export const driveSimilarQuerySchema = carIdQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(20).optional(),
});

export const driveCompareQuerySchema = z.object({
  carId: z.coerce.number().int().positive(),
  ids: z
    .string()
    .trim()
    .regex(/^\d+(,\d+){1,4}$/, 'ids 需为 2–5 个以逗号分隔的行程 ID')
    .transform((value) => [...new Set(value.split(',').map((part) => Number(part)))])
    .refine((ids) => ids.length >= 2 && ids.length <= 5, 'ids 需为 2–5 个不重复的行程 ID'),
});

export type DriveListQueryInput = z.infer<typeof driveListQuerySchema>;
export type DriveIdParamsInput = z.infer<typeof driveIdParamsSchema>;
export type CarIdQueryInput = z.infer<typeof carIdQuerySchema>;
export type DriveAnnotationBodyInput = z.infer<typeof driveAnnotationBodySchema>;
export type DriveSimilarQueryInput = z.infer<typeof driveSimilarQuerySchema>;
export type DriveCompareQueryInput = z.infer<typeof driveCompareQuerySchema>;
