import type {
  ChargingGeofenceItem,
  ChargingGeofenceListResponse,
  ChargingGeofenceUpsertRequest,
  ChargingSettingsResponse,
  ChargingSettingsUpdateRequest,
  TouRateItem,
  TouRateListResponse,
  TouRateUpsertRequest,
} from '@tesla-insight/shared';
import { request } from '../../../api/http';

/* 应用自有的电价与围栏配置（app schema，ADR-0008） */

export interface GeofenceRemovalResponse {
  id: number;
  removed: boolean;
  removedRules: number;
}

export interface TouRateRemovalResponse {
  id: number;
  removed: boolean;
}

export function getChargingGeofences(): Promise<ChargingGeofenceListResponse> {
  return request<ChargingGeofenceListResponse>({ method: 'GET', url: '/charging-cost/geofences' });
}

export function createChargingGeofence(
  body: ChargingGeofenceUpsertRequest,
): Promise<ChargingGeofenceItem> {
  return request<ChargingGeofenceItem>({
    method: 'POST',
    url: '/charging-cost/geofences',
    data: body,
  });
}

export function updateChargingGeofence(
  id: number,
  body: ChargingGeofenceUpsertRequest,
): Promise<ChargingGeofenceItem> {
  return request<ChargingGeofenceItem>({
    method: 'PUT',
    url: `/charging-cost/geofences/${id}`,
    data: body,
  });
}

export function deleteChargingGeofence(id: number): Promise<GeofenceRemovalResponse> {
  return request<GeofenceRemovalResponse>({
    method: 'DELETE',
    url: `/charging-cost/geofences/${id}`,
  });
}

export function getTouRates(): Promise<TouRateListResponse> {
  return request<TouRateListResponse>({ method: 'GET', url: '/charging-cost/tou-rates' });
}

export function createTouRate(body: TouRateUpsertRequest): Promise<TouRateItem> {
  return request<TouRateItem>({ method: 'POST', url: '/charging-cost/tou-rates', data: body });
}

export function updateTouRate(id: number, body: TouRateUpsertRequest): Promise<TouRateItem> {
  return request<TouRateItem>({
    method: 'PUT',
    url: `/charging-cost/tou-rates/${id}`,
    data: body,
  });
}

export function deleteTouRate(id: number): Promise<TouRateRemovalResponse> {
  return request<TouRateRemovalResponse>({
    method: 'DELETE',
    url: `/charging-cost/tou-rates/${id}`,
  });
}

export function getChargingSettings(): Promise<ChargingSettingsResponse> {
  return request<ChargingSettingsResponse>({ method: 'GET', url: '/charging-cost/settings' });
}

export function updateChargingSettings(
  body: ChargingSettingsUpdateRequest,
): Promise<ChargingSettingsResponse> {
  return request<ChargingSettingsResponse>({
    method: 'PUT',
    url: '/charging-cost/settings',
    data: body,
  });
}
