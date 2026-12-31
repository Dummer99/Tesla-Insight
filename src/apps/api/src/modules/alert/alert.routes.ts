import { Router } from 'express';
import { requirePermission } from '../../middlewares/permission.js';
import { validate } from '../../middlewares/validate.js';
import { alertController } from './alert.controller.js';
import {
  alertAckParamsSchema,
  alertAckQuerySchema,
  alertEvaluateQuerySchema,
  alertListQuerySchema,
  alertRuleBodySchema,
  alertRuleParamsSchema,
} from './alert.schema.js';

export const alertRoutes: Router = Router();

alertRoutes.get(
  '/',
  requirePermission('alert:read'),
  validate({ query: alertListQuerySchema }),
  alertController.list,
);
alertRoutes.post(
  '/evaluate',
  requirePermission('alert:write'),
  validate({ query: alertEvaluateQuerySchema }),
  alertController.evaluate,
);
alertRoutes.get('/rules', requirePermission('alert:read'), alertController.rules);
alertRoutes.put(
  '/rules/:code',
  requirePermission('alert:write'),
  validate({ params: alertRuleParamsSchema, body: alertRuleBodySchema }),
  alertController.updateRule,
);
alertRoutes.post(
  '/:id/acknowledge',
  requirePermission('alert:write'),
  validate({ params: alertAckParamsSchema, query: alertAckQuerySchema }),
  alertController.acknowledge,
);
