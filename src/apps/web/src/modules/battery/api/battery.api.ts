import type {
  BatteryCaptureResponse,
  BatteryOverviewResponse,
  BatteryProfileResponse,
  BatteryProfileUpdateRequest,
} from '@tesla-insight/shared';
import { request } from '../../../api/http';

export function getBatteryOverview(carId: number): Promise<BatteryOverviewResponse> {
  return request<BatteryOverviewResponse>({
    method: 'GET',
    url: '/battery/overview',
    params: { carId },
  });
}

export function captureBatterySnapshots(carId: number): Promise<BatteryCaptureResponse> {
  return request<BatteryCaptureResponse>({
    method: 'POST',
    url: '/battery/snapshots/capture',
    params: { carId },
  });
}

export function updateBatteryProfile(
  carId: number,
  body: BatteryProfileUpdateRequest,
): Promise<BatteryProfileResponse> {
  return request<BatteryProfileResponse>({
    method: 'PUT',
    url: '/battery/profile',
    params: { carId },
    data: body,
  });
}
