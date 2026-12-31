import { ERROR_CODES } from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';

export function carNotFound(carId: number): AppError {
  return new AppError(ERROR_CODES.CAR_NOT_FOUND, '车辆不存在', 404, { carId });
}
