import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type {
  CarIdQueryInput,
  ChargeAnalysisQueryInput,
  ChargeIdParamsInput,
  ChargeListQueryInput,
} from './charge.schema.js';
import * as chargeService from './charge.service.js';

export const chargeController = {
  async list(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as ChargeListQueryInput;
    const result = await chargeService.listCharges(query, { bypassCache: req.bypassCache });
    res.json(successResponse(result, req.requestId));
  },

  async analysis(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as ChargeAnalysisQueryInput;
    const result = await chargeService.getChargeAnalysis(query.carId, query, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },

  async detail(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as ChargeIdParamsInput;
    const query = req.validated.query as CarIdQueryInput;
    const result = await chargeService.getChargeDetail(query.carId, params.id, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },
};
