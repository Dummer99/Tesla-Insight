import { Router } from 'express';
import { requirePermission } from '../../middlewares/permission.js';
import { validate } from '../../middlewares/validate.js';
import { syncController } from './sync.controller.js';
import { syncQuerySchema } from './sync.schema.js';

export const syncRoutes: Router = Router();

syncRoutes.get(
  '/status',
  requirePermission('sync:read'),
  validate({ query: syncQuerySchema }),
  syncController.status,
);
syncRoutes.post(
  '/refresh',
  requirePermission('sync:write'),
  validate({ query: syncQuerySchema }),
  syncController.refresh,
);
