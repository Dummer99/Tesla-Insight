import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type {
  CarIdQueryInput,
  DriveAnnotationBodyInput,
  DriveCompareQueryInput,
  DriveIdParamsInput,
  DriveListQueryInput,
  DriveSimilarQueryInput,
} from './drive.schema.js';
import * as driveService from './drive.service.js';

export const driveController = {
  async list(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as DriveListQueryInput;
    const result = await driveService.listDrives(query, { bypassCache: req.bypassCache });
    res.json(successResponse(result, req.requestId));
  },

  async detail(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as DriveIdParamsInput;
    const query = req.validated.query as CarIdQueryInput;
    const result = await driveService.getDriveDetail(query.carId, params.id, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },

  async tags(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as CarIdQueryInput;
    const result = await driveService.getDriveTags(query.carId, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },

  async putAnnotation(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as DriveIdParamsInput;
    const body = req.validated.body as DriveAnnotationBodyInput;
    const result = await driveService.saveDriveAnnotation(body.carId, params.id, body);
    res.json(successResponse(result, req.requestId));
  },

  async deleteAnnotation(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as DriveIdParamsInput;
    const query = req.validated.query as CarIdQueryInput;
    const result = await driveService.removeDriveAnnotation(query.carId, params.id);
    res.json(successResponse(result, req.requestId));
  },

  async similar(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as DriveIdParamsInput;
    const query = req.validated.query as DriveSimilarQueryInput;
    const result = await driveService.getDriveSimilarDrives(
      query.carId,
      params.id,
      query.limit ?? 10,
      { bypassCache: req.bypassCache },
    );
    res.json(successResponse(result, req.requestId));
  },

  async compare(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as DriveCompareQueryInput;
    const result = await driveService.compareDrives(query.carId, query.ids, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },
};
