import type {
  ChargingGeofenceItem,
  ChargingPlacesResponse,
  FrequentPlacesResponse,
  HeatmapResponse,
  RegionFootprintResponse,
  StayPointNameRequest,
  StayPointsResponse,
} from '@tesla-insight/shared';
import { request } from '../../../api/http';

export function getHeatmap(carId: number, from?: string, to?: string): Promise<HeatmapResponse> {
  return request<HeatmapResponse>({
    method: 'GET',
    url: '/location/heatmap',
    params: { carId, ...(from ? { from } : {}), ...(to ? { to } : {}) },
  });
}

export function getFrequentPlaces(carId: number): Promise<FrequentPlacesResponse> {
  return request<FrequentPlacesResponse>({
    method: 'GET',
    url: '/location/frequent-places',
    params: { carId },
  });
}

export function getRegions(carId: number): Promise<RegionFootprintResponse> {
  return request<RegionFootprintResponse>({
    method: 'GET',
    url: '/location/regions',
    params: { carId },
  });
}

export function getChargingPlaces(carId: number): Promise<ChargingPlacesResponse> {
  return request<ChargingPlacesResponse>({
    method: 'GET',
    url: '/location/charging-places',
    params: { carId },
  });
}

export function getStayPoints(carId: number): Promise<StayPointsResponse> {
  return request<StayPointsResponse>({
    method: 'GET',
    url: '/location/stay-points',
    params: { carId },
  });
}

export function nameStayPoint(body: StayPointNameRequest): Promise<ChargingGeofenceItem> {
  return request<ChargingGeofenceItem>({
    method: 'PUT',
    url: '/location/stay-points/name',
    data: body,
  });
}
