import type { Request, Response } from 'express';
import type { AlertRuleCode } from '@tesla-insight/shared';
import { successResponse } from '../../common/http/index.js';
import type {
  AlertAckParamsInput,
  AlertAckQueryInput,
  AlertEvaluateQueryInput,
  AlertListQueryInput,
  AlertRuleBodyInput,
  AlertRuleParamsInput,
} from './alert.schema.js';
import * as alertService from './alert.service.js';

export const alertController = {
  async list(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as AlertListQueryInput;
    const result = await alertService.listAlerts(query.carId, query.limit);
    res.json(successResponse(result, req.requestId));
  },

  async evaluate(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as AlertEvaluateQueryInput;
    const result = await alertService.evaluateAlerts(query.carId);
    res.json(successResponse(result, req.requestId));
  },

  async acknowledge(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as AlertAckParamsInput;
    const query = req.validated.query as AlertAckQueryInput;
    const result = await alertService.acknowledgeAlert(query.carId, params.id);
    res.json(successResponse(result, req.requestId));
  },

  async rules(_req: Request, res: Response): Promise<void> {
    const result = await alertService.getRules();
    res.json(successResponse(result, _req.requestId));
  },

  async updateRule(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as AlertRuleParamsInput;
    const body = req.validated.body as AlertRuleBodyInput;
    const result = await alertService.updateRule(params.code as AlertRuleCode, body);
    res.json(successResponse(result, req.requestId));
  },
};
