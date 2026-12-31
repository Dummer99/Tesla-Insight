import { ERROR_CODES } from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';

export function chargeNotFound(chargingProcessId: number): AppError {
  return new AppError(ERROR_CODES.CHARGE_NOT_FOUND, '充电记录不存在', 404, { chargingProcessId });
}

export function geofenceNotFound(id: number): AppError {
  return new AppError(ERROR_CODES.NOT_FOUND, '围栏不存在', 404, { geofenceId: id });
}

export function geofenceMissing(geofenceId: number): AppError {
  return new AppError(ERROR_CODES.VALIDATION_ERROR, '关联的围栏不存在', 400, { geofenceId });
}

export function touRateNotFound(id: number): AppError {
  return new AppError(ERROR_CODES.NOT_FOUND, '时段规则不存在', 404, { touRateId: id });
}

export function rateOverlap(conflictId: number, hourStart: number, hourEnd: number): AppError {
  return new AppError(
    ERROR_CODES.CONFLICT,
    `时段与已有规则（${String(hourStart).padStart(2, '0')}:00–${String(hourEnd).padStart(2, '0')}:00）重叠`,
    409,
    { conflictId },
  );
}
