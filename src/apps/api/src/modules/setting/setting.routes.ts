import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { dataQualityQuerySchema } from './setting.schema.js';
import { settingController } from './setting.controller.js';

export const settingRoutes: Router = Router();

settingRoutes.get('/map-config', settingController.mapConfig);
settingRoutes.get('/connections', settingController.connections);
settingRoutes.get(
  '/data-quality',
  validate({ query: dataQualityQuerySchema }),
  settingController.dataQuality,
);
