import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type {
  ChargeIdParams,
  ChargingSettingsBodyInput,
  CostOverrideBody,
  CostStatusQuery,
  GeofenceBodyInput,
  GeofenceParamsInput,
  TouRateBodyInput,
  TouRateParamsInput,
} from './charging-cost.schema.js';
import * as chargingCostService from './charging-cost.service.js';

export const chargingCostController = {
  async status(req: Request, res: Response): Promise<void> {
    // carId 已由 schema 校验；费用配置为全局状态
    void (req.validated.query as CostStatusQuery);
    const result = await chargingCostService.getCostConfigStatus({ bypassCache: req.bypassCache });
    res.json(successResponse(result, req.requestId));
  },

  async putOverride(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as ChargeIdParams;
    const body = req.validated.body as CostOverrideBody;
    const result = await chargingCostService.upsertOverride(params.id, body);
    res.json(successResponse(result, req.requestId));
  },

  async deleteOverride(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as ChargeIdParams;
    const query = req.validated.query as { carId: number };
    const result = await chargingCostService.removeOverride(query.carId, params.id);
    res.json(successResponse(result, req.requestId));
  },

  /* ---------------------------- 围栏配置 ---------------------------- */

  async listGeofences(_req: Request, res: Response): Promise<void> {
    const result = await chargingCostService.listGeofences();
    res.json(successResponse(result, _req.requestId));
  },

  async createGeofence(req: Request, res: Response): Promise<void> {
    const body = req.validated.body as GeofenceBodyInput;
    const result = await chargingCostService.createGeofence(body);
    res.status(201).json(successResponse(result, req.requestId));
  },

  async updateGeofence(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as GeofenceParamsInput;
    const body = req.validated.body as GeofenceBodyInput;
    const result = await chargingCostService.updateGeofence(params.id, body);
    res.json(successResponse(result, req.requestId));
  },

  async removeGeofence(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as GeofenceParamsInput;
    const result = await chargingCostService.removeGeofence(params.id);
    res.json(successResponse(result, req.requestId));
  },

  /* ---------------------------- 时段规则 ---------------------------- */

  async listTouRates(req: Request, res: Response): Promise<void> {
    const result = await chargingCostService.listTouRates();
    res.json(successResponse(result, req.requestId));
  },

  async createTouRate(req: Request, res: Response): Promise<void> {
    const body = req.validated.body as TouRateBodyInput;
    const result = await chargingCostService.createTouRate(body);
    res.status(201).json(successResponse(result, req.requestId));
  },

  async updateTouRate(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as TouRateParamsInput;
    const body = req.validated.body as TouRateBodyInput;
    const result = await chargingCostService.updateTouRate(params.id, body);
    res.json(successResponse(result, req.requestId));
  },

  async removeTouRate(req: Request, res: Response): Promise<void> {
    const params = req.validated.params as TouRateParamsInput;
    const result = await chargingCostService.removeTouRate(params.id);
    res.json(successResponse(result, req.requestId));
  },

  /* ---------------------------- 默认电价设置 ---------------------------- */

  async getSettings(req: Request, res: Response): Promise<void> {
    const result = await chargingCostService.getChargingSettings();
    res.json(successResponse(result, req.requestId));
  },

  async updateSettings(req: Request, res: Response): Promise<void> {
    const body = req.validated.body as ChargingSettingsBodyInput;
    const result = await chargingCostService.updateChargingSettings(body);
    res.json(successResponse(result, req.requestId));
  },
};
