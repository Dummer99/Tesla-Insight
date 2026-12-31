import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type {
  HeatmapQueryInput,
  LocationCarQueryInput,
  StayPointNameBodyInput,
} from './location.schema.js';
import * as locationService from './location.service.js';

export const locationController = {
  async heatmap(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as HeatmapQueryInput;
    const result = await locationService.getHeatmap(query.carId, query.from, query.to, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },

  async frequentPlaces(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as LocationCarQueryInput;
    const result = await locationService.getFrequentPlaces(query.carId, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },

  async regions(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as LocationCarQueryInput;
    const result = await locationService.getRegions(query.carId, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },

  async stayPoints(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as LocationCarQueryInput;
    const result = await locationService.getStayPoints(query.carId, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },

  async nameStayPoint(req: Request, res: Response): Promise<void> {
    const body = req.validated.body as StayPointNameBodyInput;
    const result = await locationService.nameStayPoint(body);
    res.json(successResponse(result, req.requestId));
  },

  async chargingPlaces(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as LocationCarQueryInput;
    const result = await locationService.getChargingPlaces(query.carId, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },
};
