import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import {
  exportQuerySchema,
  overviewQuerySchema,
  reportQuerySchema,
  trendQuerySchema,
} from './stats.schema.js';
import { statsController } from './stats.controller.js';

export const statsRoutes: Router = Router();

statsRoutes.get('/overview', validate({ query: overviewQuerySchema }), statsController.overview);
statsRoutes.get('/report', validate({ query: reportQuerySchema }), statsController.report);
statsRoutes.get('/trend', validate({ query: trendQuerySchema }), statsController.trend);
statsRoutes.get(
  '/export/drives.csv',
  validate({ query: exportQuerySchema }),
  statsController.exportDrives,
);
statsRoutes.get(
  '/export/charges.csv',
  validate({ query: exportQuerySchema }),
  statsController.exportCharges,
);
