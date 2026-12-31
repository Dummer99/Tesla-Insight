import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type { DataQualityQueryInput } from './setting.schema.js';
import * as settingService from './setting.service.js';

export const settingController = {
  async mapConfig(req: Request, res: Response): Promise<void> {
    res.json(successResponse(settingService.getMapConfig(), req.requestId));
  },

  async connections(req: Request, res: Response): Promise<void> {
    const result = await settingService.getConnectionStatus();
    res.json(successResponse(result, req.requestId));
  },

  async dataQuality(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as DataQualityQueryInput;
    const result = await settingService.getDataQuality(query.carId, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },
};
