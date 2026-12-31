import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { driveController } from './drive.controller.js';
import {
  carIdQuerySchema,
  driveAnnotationBodySchema,
  driveCompareQuerySchema,
  driveIdParamsSchema,
  driveListQuerySchema,
  driveSimilarQuerySchema,
} from './drive.schema.js';

export const driveRoutes: Router = Router();

driveRoutes.get('/', validate({ query: driveListQuerySchema }), driveController.list);
// 固定路径必须先于 /:id 注册，避免被参数路由吞掉
driveRoutes.get('/tags', validate({ query: carIdQuerySchema }), driveController.tags);
driveRoutes.get('/compare', validate({ query: driveCompareQuerySchema }), driveController.compare);
driveRoutes.put(
  '/:id/annotation',
  validate({ params: driveIdParamsSchema, body: driveAnnotationBodySchema }),
  driveController.putAnnotation,
);
driveRoutes.delete(
  '/:id/annotation',
  validate({ params: driveIdParamsSchema, query: carIdQuerySchema }),
  driveController.deleteAnnotation,
);
driveRoutes.get(
  '/:id/similar',
  validate({ params: driveIdParamsSchema, query: driveSimilarQuerySchema }),
  driveController.similar,
);
driveRoutes.get(
  '/:id',
  validate({ params: driveIdParamsSchema, query: carIdQuerySchema }),
  driveController.detail,
);
