import { Router } from 'express';
import { validate } from '../../middlewares/validate.js';
import { chargeController } from './charge.controller.js';
import {
  carIdQuerySchema,
  chargeAnalysisQuerySchema,
  chargeIdParamsSchema,
  chargeListQuerySchema,
} from './charge.schema.js';

export const chargeRoutes: Router = Router();

chargeRoutes.get('/', validate({ query: chargeListQuerySchema }), chargeController.list);
// 固定路径必须先于 /:id 注册
chargeRoutes.get(
  '/analysis',
  validate({ query: chargeAnalysisQuerySchema }),
  chargeController.analysis,
);
chargeRoutes.get(
  '/:id',
  validate({ params: chargeIdParamsSchema, query: carIdQuerySchema }),
  chargeController.detail,
);
