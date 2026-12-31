import {
  ERROR_CODES,
  type MaintenanceItem,
  type MaintenanceListResponse,
  type MaintenanceType,
  type MaintenanceUpsertRequest,
} from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import { toIsoOrNull } from '../../common/utils/index.js';
import { getCarSummary } from '../car/index.js';
import * as maintenanceRepository from './maintenance.repository.js';
import type { MaintenancePrismaData } from './maintenance.repository.js';

interface MaintenanceRecordLike {
  id: number;
  carId: number;
  type: string;
  title: string;
  odometerKm: unknown;
  performedAt: Date | null;
  dueAt: Date | null;
  dueOdometerKm: unknown;
  costYuan: unknown;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapRecord(row: MaintenanceRecordLike): MaintenanceItem {
  return {
    id: row.id,
    carId: row.carId,
    type: row.type as MaintenanceType,
    title: row.title,
    odometerKm: toNumber(row.odometerKm),
    performedAt: toIsoOrNull(row.performedAt),
    dueAt: toIsoOrNull(row.dueAt),
    dueOdometerKm: toNumber(row.dueOdometerKm),
    costYuan: toNumber(row.costYuan),
    note: row.note,
    createdAt: toIsoOrNull(row.createdAt) ?? new Date(0).toISOString(),
    updatedAt: toIsoOrNull(row.updatedAt) ?? new Date(0).toISOString(),
  };
}

function toPrismaData(body: MaintenanceUpsertRequest): MaintenancePrismaData {
  return {
    type: body.type,
    title: body.title,
    odometerKm: body.odometerKm ?? null,
    performedAt: body.performedAt ? new Date(body.performedAt) : null,
    dueAt: body.dueAt ? new Date(body.dueAt) : null,
    dueOdometerKm: body.dueOdometerKm ?? null,
    costYuan: body.costYuan ?? null,
    note: body.note ?? null,
  };
}

export async function listMaintenance(carId: number): Promise<MaintenanceListResponse> {
  await getCarSummary(carId);
  const rows = await maintenanceRepository.listRecords(carId);
  return { items: rows.map(mapRecord) };
}

export async function createMaintenance(
  carId: number,
  body: MaintenanceUpsertRequest,
): Promise<MaintenanceItem> {
  await getCarSummary(carId);
  const row = await maintenanceRepository.insertRecord(carId, toPrismaData(body));
  return mapRecord(row);
}

export async function updateMaintenance(
  carId: number,
  id: number,
  body: MaintenanceUpsertRequest,
): Promise<MaintenanceItem> {
  await getCarSummary(carId);
  const row = await maintenanceRepository.updateRecord(id, carId, toPrismaData(body));
  if (!row) {
    throw new AppError(ERROR_CODES.NOT_FOUND, '保养记录不存在', 404, { id });
  }
  return mapRecord(row);
}

export async function deleteMaintenance(
  carId: number,
  id: number,
): Promise<{ id: number; deleted: boolean }> {
  const count = await maintenanceRepository.deleteRecord(id, carId);
  if (count === 0) {
    throw new AppError(ERROR_CODES.NOT_FOUND, '保养记录不存在', 404, { id });
  }
  return { id, deleted: true };
}
