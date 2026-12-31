import type { SyncRefreshResponse, SyncStatusResponse } from '@tesla-insight/shared';
import { request } from '../../../api/http';

export function getSyncStatus(carId: number): Promise<SyncStatusResponse> {
  return request<SyncStatusResponse>({ method: 'GET', url: '/sync/status', params: { carId } });
}

export function refreshSync(carId: number): Promise<SyncRefreshResponse> {
  return request<SyncRefreshResponse>({ method: 'POST', url: '/sync/refresh', params: { carId } });
}
