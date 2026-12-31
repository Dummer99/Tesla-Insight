import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type { SyncQueryInput } from './sync.schema.js';
import * as syncService from './sync.service.js';

export const syncController = {
  async status(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as SyncQueryInput;
    const result = await syncService.getSyncStatus(query.carId);
    res.json(successResponse(result, req.requestId));
  },

  async refresh(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as SyncQueryInput;
    const result = await syncService.refreshMaterializedViews(query.carId);
    res.json(successResponse(result, req.requestId));
  },
};
