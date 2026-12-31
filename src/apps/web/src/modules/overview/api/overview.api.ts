import type { OverviewResponse } from '@tesla-insight/shared';
import { request } from '../../../api/http';

export function getOverview(carId: number, date?: string): Promise<OverviewResponse> {
  return request<OverviewResponse>({
    method: 'GET',
    url: '/stats/overview',
    params: date ? { carId, date } : { carId },
  });
}
