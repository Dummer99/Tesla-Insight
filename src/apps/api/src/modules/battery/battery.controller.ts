import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type { BatteryProfileBodyInput, BatteryQueryInput } from './battery.schema.js';
import * as batteryService from './battery.service.js';

export const batteryController = {
  async overview(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as BatteryQueryInput;
    const result = await batteryService.getBatteryOverview(query.carId);
    res.json(successResponse(result, req.requestId));
  },

  async capture(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as BatteryQueryInput;
    const result = await batteryService.captureSnapshots(query.carId);
    res.json(successResponse(result, req.requestId));
  },

  async updateProfile(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as BatteryQueryInput;
    const body = req.validated.body as BatteryProfileBodyInput;
    const result = await batteryService.updateProfile(query.carId, body);
    res.json(successResponse(result, req.requestId));
  },
};
