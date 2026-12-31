import { z } from 'zod';

export const channelTestBodySchema = z
  .object({
    kind: z.enum(['teslamate_api', 'feishu', 'wecom']),
    carId: z.coerce.number().int().positive().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.kind === 'teslamate_api' && value.carId === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: '测试 TeslaMate API 需要提供 carId',
        path: ['carId'],
      });
    }
  });

export type ChannelTestBodyInput = z.infer<typeof channelTestBodySchema>;
