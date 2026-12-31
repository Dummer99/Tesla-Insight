import type {
  ChargeAnalysisResponse,
  ChargeDetail,
  ChargeListResponse,
  ChargingCostStatus,
  CostOverrideRemovalResponse,
  CostOverrideRequest,
  CostOverrideResponse,
} from '@tesla-insight/shared';
import { request } from '../../../api/http';

export interface ChargeListParams {
  carId: number;
  from: string;
  to: string;
  page?: number;
  pageSize?: number;
  q?: string;
}

export function listCharges(params: ChargeListParams): Promise<ChargeListResponse> {
  return request<ChargeListResponse>({ method: 'GET', url: '/charges', params });
}

export function getChargeDetail(chargeId: number, carId: number): Promise<ChargeDetail> {
  return request<ChargeDetail>({ method: 'GET', url: `/charges/${chargeId}`, params: { carId } });
}

export function getChargingCostStatus(carId: number): Promise<ChargingCostStatus> {
  return request<ChargingCostStatus>({
    method: 'GET',
    url: '/charging-cost/status',
    params: { carId },
  });
}

export function putChargeCost(
  chargeId: number,
  body: CostOverrideRequest,
): Promise<CostOverrideResponse> {
  return request<CostOverrideResponse>({
    method: 'PUT',
    url: `/charges/${chargeId}/cost`,
    data: body,
  });
}

export function deleteChargeCost(
  chargeId: number,
  carId: number,
): Promise<CostOverrideRemovalResponse> {
  return request<CostOverrideRemovalResponse>({
    method: 'DELETE',
    url: `/charges/${chargeId}/cost`,
    params: { carId },
  });
}

export function getChargeAnalysis(
  carId: number,
  from: string,
  to: string,
): Promise<ChargeAnalysisResponse> {
  return request<ChargeAnalysisResponse>({
    method: 'GET',
    url: '/charges/analysis',
    params: { carId, from, to },
  });
}
