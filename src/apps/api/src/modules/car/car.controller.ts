import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import * as carService from './car.service.js';
import type { CarIdParams } from './car.schema.js';

export const carController = {
  async list(req: Request, res: Response): Promise<void> {
    const result = await carService.listCars({ bypassCache: req.bypassCache });
    res.json(successResponse(result, req.requestId));
  },

  async status(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as CarIdParams;
    const result = await carService.getCarStatus(params.id, { bypassCache: req.bypassCache });
    res.json(successResponse(result, req.requestId));
  },
};
