import type { ConnectionStatusResponse, DataQualityResponse } from '@tesla-insight/shared';
import { request } from '../../../api/http';

export function getConnectionStatus(): Promise<ConnectionStatusResponse> {
  return request<ConnectionStatusResponse>({
    method: 'GET',
    url: '/settings/connections',
  });
}

export function getDataQuality(carId: number): Promise<DataQualityResponse> {
  return request<DataQualityResponse>({
    method: 'GET',
    url: '/settings/data-quality',
    params: { carId },
  });
}
