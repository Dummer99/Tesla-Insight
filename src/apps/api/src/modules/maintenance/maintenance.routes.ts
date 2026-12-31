import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { maintenanceController } from './maintenance.controller.js';
import {
  maintenanceBodySchema,
  maintenanceListQuerySchema,
  maintenanceParamsSchema,
} from './maintenance.schema.js';

export const maintenanceRoutes: Router = Router();

maintenanceRoutes.get(
  '/',
  validate({ query: maintenanceListQuerySchema }),
  maintenanceController.list,
);
maintenanceRoutes.post(
  '/',
  validate({ query: maintenanceListQuerySchema, body: maintenanceBodySchema }),
  maintenanceController.create,
);
maintenanceRoutes.put(
  '/:id',
  validate({
    params: maintenanceParamsSchema,
    query: maintenanceListQuerySchema,
    body: maintenanceBodySchema,
  }),
  maintenanceController.update,
);
maintenanceRoutes.delete(
  '/:id',
  validate({ params: maintenanceParamsSchema, query: maintenanceListQuerySchema }),
  maintenanceController.remove,
);
