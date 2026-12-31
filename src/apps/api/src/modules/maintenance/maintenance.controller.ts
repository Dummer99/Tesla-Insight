import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type {
  MaintenanceBodyInput,
  MaintenanceListQueryInput,
  MaintenanceParamsInput,
} from './maintenance.schema.js';
import * as maintenanceService from './maintenance.service.js';

export const maintenanceController = {
  async list(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as MaintenanceListQueryInput;
    const result = await maintenanceService.listMaintenance(query.carId);
    res.json(successResponse(result, req.requestId));
  },

  async create(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as MaintenanceListQueryInput;
    const body = req.validated.body as MaintenanceBodyInput;
    const result = await maintenanceService.createMaintenance(query.carId, body);
    res.status(201).json(successResponse(result, req.requestId));
  },

  async update(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as MaintenanceListQueryInput;
    const params = req.validated.params as MaintenanceParamsInput;
    const body = req.validated.body as MaintenanceBodyInput;
    const result = await maintenanceService.updateMaintenance(query.carId, params.id, body);
    res.json(successResponse(result, req.requestId));
  },

  async remove(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as MaintenanceListQueryInput;
    const params = req.validated.params as MaintenanceParamsInput;
    const result = await maintenanceService.deleteMaintenance(query.carId, params.id);
    res.json(successResponse(result, req.requestId));
  },
};
