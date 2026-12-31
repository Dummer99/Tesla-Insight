import { ERROR_CODES } from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';

export function chargeNotFound(chargeId: number): AppError {
  return new AppError(ERROR_CODES.CHARGE_NOT_FOUND, '充电记录不存在', 404, { chargeId });
}
