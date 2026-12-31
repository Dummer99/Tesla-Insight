import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { locationController } from './location.controller.js';
import {
  heatmapQuerySchema,
  locationCarQuerySchema,
  stayPointNameBodySchema,
} from './location.schema.js';

export const locationRoutes: Router = Router();

locationRoutes.get('/heatmap', validate({ query: heatmapQuerySchema }), locationController.heatmap);
locationRoutes.get(
  '/frequent-places',
  validate({ query: locationCarQuerySchema }),
  locationController.frequentPlaces,
);
locationRoutes.get(
  '/regions',
  validate({ query: locationCarQuerySchema }),
  locationController.regions,
);
locationRoutes.get(
  '/stay-points',
  validate({ query: locationCarQuerySchema }),
  locationController.stayPoints,
);
locationRoutes.put(
  '/stay-points/name',
  validate({ body: stayPointNameBodySchema }),
  locationController.nameStayPoint,
);
locationRoutes.get(
  '/charging-places',
  validate({ query: locationCarQuerySchema }),
  locationController.chargingPlaces,
);
