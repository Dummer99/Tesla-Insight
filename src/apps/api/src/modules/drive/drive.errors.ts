import { ERROR_CODES } from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';

export function driveNotFound(driveId: number): AppError {
  return new AppError(ERROR_CODES.DRIVE_NOT_FOUND, '行程不存在', 404, { driveId });
}

export function invalidCompareIds(): AppError {
  return new AppError(ERROR_CODES.VALIDATION_ERROR, 'ids 需为 2–5 个不重复的行程 ID', 400);
}
