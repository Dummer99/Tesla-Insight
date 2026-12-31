import type { CarListResponse, CarStatusResponse } from '@tesla-insight/shared';
import { request } from './http';

export function getCars(): Promise<CarListResponse> {
  return request<CarListResponse>({ method: 'GET', url: '/cars' });
}

export function getCarStatus(carId: number): Promise<CarStatusResponse> {
  return request<CarStatusResponse>({ method: 'GET', url: `/cars/${carId}/status` });
}
