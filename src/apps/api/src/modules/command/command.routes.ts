import { Router } from 'express';
import { requirePermission } from '../../middlewares/permission.js';
import { validate } from '../../middlewares/validate.js';
import { commandController } from './command.controller.js';
import {
  commandCarQuerySchema,
  commandExecuteBodySchema,
  commandExecuteParamsSchema,
  commandLogsQuerySchema,
} from './command.schema.js';

export const commandRoutes: Router = Router();

commandRoutes.get(
  '/catalog',
  requirePermission('command:read'),
  validate({ query: commandCarQuerySchema }),
  commandController.catalog,
);
commandRoutes.post(
  '/:carId',
  validate({ params: commandExecuteParamsSchema, body: commandExecuteBodySchema }),
  commandController.execute,
);
commandRoutes.get(
  '/logs',
  requirePermission('command:read'),
  validate({ query: commandLogsQuerySchema }),
  commandController.logs,
);
