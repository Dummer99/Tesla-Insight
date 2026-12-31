import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import {
  chargeIdParamsSchema,
  chargingSettingsBodySchema,
  costOverrideBodySchema,
  costStatusQuerySchema,
  geofenceBodySchema,
  geofenceParamsSchema,
  touRateBodySchema,
  touRateParamsSchema,
} from './charging-cost.schema.js';
import { chargingCostController } from './charging-cost.controller.js';

/** 挂载于 /api/v1/charges：费用覆盖（写 app schema） */
export const chargingCostOverrideRoutes: Router = Router();

chargingCostOverrideRoutes.put(
  '/:id/cost',
  validate({ params: chargeIdParamsSchema, body: costOverrideBodySchema }),
  chargingCostController.putOverride,
);
chargingCostOverrideRoutes.delete(
  '/:id/cost',
  validate({ params: chargeIdParamsSchema, query: costStatusQuerySchema }),
  chargingCostController.deleteOverride,
);

/** 挂载于 /api/v1/charging-cost：费用配置状态 + 电价/围栏配置（app schema，ADR-0008） */
export const chargingCostStatusRoutes: Router = Router();

chargingCostStatusRoutes.get(
  '/status',
  validate({ query: costStatusQuerySchema }),
  chargingCostController.status,
);

chargingCostStatusRoutes.get('/geofences', chargingCostController.listGeofences);
chargingCostStatusRoutes.post(
  '/geofences',
  validate({ body: geofenceBodySchema }),
  chargingCostController.createGeofence,
);
chargingCostStatusRoutes.put(
  '/geofences/:id',
  validate({ params: geofenceParamsSchema, body: geofenceBodySchema }),
  chargingCostController.updateGeofence,
);
chargingCostStatusRoutes.delete(
  '/geofences/:id',
  validate({ params: geofenceParamsSchema }),
  chargingCostController.removeGeofence,
);

chargingCostStatusRoutes.get('/tou-rates', chargingCostController.listTouRates);
chargingCostStatusRoutes.post(
  '/tou-rates',
  validate({ body: touRateBodySchema }),
  chargingCostController.createTouRate,
);
chargingCostStatusRoutes.put(
  '/tou-rates/:id',
  validate({ params: touRateParamsSchema, body: touRateBodySchema }),
  chargingCostController.updateTouRate,
);
chargingCostStatusRoutes.delete(
  '/tou-rates/:id',
  validate({ params: touRateParamsSchema }),
  chargingCostController.removeTouRate,
);

chargingCostStatusRoutes.get('/settings', chargingCostController.getSettings);
chargingCostStatusRoutes.put(
  '/settings',
  validate({ body: chargingSettingsBodySchema }),
  chargingCostController.updateSettings,
);
