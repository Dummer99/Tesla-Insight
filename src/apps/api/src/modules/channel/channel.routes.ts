import { Router } from 'express';
import { requirePermission } from '../../middlewares/permission.js';
import { validate } from '../../middlewares/validate.js';
import { channelController } from './channel.controller.js';
import { channelTestBodySchema } from './channel.schema.js';

export const channelRoutes: Router = Router();

channelRoutes.get('/status', requirePermission('channel:read'), channelController.status);
channelRoutes.post(
  '/test',
  requirePermission('channel:write'),
  validate({ body: channelTestBodySchema }),
  channelController.test,
);
