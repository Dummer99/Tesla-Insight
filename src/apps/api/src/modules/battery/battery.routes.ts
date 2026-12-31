import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { batteryController } from './battery.controller.js';
import { batteryProfileBodySchema, batteryQuerySchema } from './battery.schema.js';

export const batteryRoutes: Router = Router();

batteryRoutes.get('/overview', validate({ query: batteryQuerySchema }), batteryController.overview);
batteryRoutes.post(
  '/snapshots/capture',
  validate({ query: batteryQuerySchema }),
  batteryController.capture,
);
batteryRoutes.put(
  '/profile',
  validate({ query: batteryQuerySchema, body: batteryProfileBodySchema }),
  batteryController.updateProfile,
);
