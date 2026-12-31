import type {
  MaintenanceItem,
  MaintenanceListResponse,
  MaintenanceUpsertRequest,
} from '@tesla-insight/shared';
import { request } from '../../../api/http';

export function getMaintenanceRecords(carId: number): Promise<MaintenanceListResponse> {
  return request<MaintenanceListResponse>({
    method: 'GET',
    url: '/maintenance',
    params: { carId },
  });
}

export function createMaintenanceRecord(
  carId: number,
  body: MaintenanceUpsertRequest,
): Promise<MaintenanceItem> {
  return request<MaintenanceItem>({
    method: 'POST',
    url: '/maintenance',
    params: { carId },
    data: body,
  });
}

export function updateMaintenanceRecord(
  carId: number,
  id: number,
  body: MaintenanceUpsertRequest,
): Promise<MaintenanceItem> {
  return request<MaintenanceItem>({
    method: 'PUT',
    url: `/maintenance/${id}`,
    params: { carId },
    data: body,
  });
}

export function deleteMaintenanceRecord(
  carId: number,
  id: number,
): Promise<{ id: number; deleted: boolean }> {
  return request<{ id: number; deleted: boolean }>({
    method: 'DELETE',
    url: `/maintenance/${id}`,
    params: { carId },
  });
}
