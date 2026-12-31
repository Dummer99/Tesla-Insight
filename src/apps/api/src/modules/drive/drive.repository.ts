import {
  DRIVING_EVENT_CONFIRM_SAMPLES,
  HARD_ACCEL_G,
  HARD_BRAKE_G,
  MAX_ACCEL_SAMPLE_GAP_S,
  OVERSPEED_KMH,
} from '@tesla-insight/shared';
import { toUtcTimestamp } from '../../common/utils/index.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { getPrisma } from '../../infra/prisma/index.js';
import { loadSql, readOnlyQuery } from '../../infra/teslamate/index.js';
import { GRAVITY_MPS2 } from '../metric/index.js';
import type {
  DriveCountRow,
  DriveDrivingEventRow,
  DriveDrivingSummaryRow,
  DriveEnergyRow,
  DrivePositionsRow,
  DriveRow,
  DriveSimilarRow,
  DriveTrackSignatureRow,
} from './drive.types.js';

export interface DriveListParams {
  carId: number;
  from: Date;
  to: Date;
  limit: number;
  offset: number;
  sortField: 'distance' | 'durationMin' | 'speedMax' | null;
  sortDirection: 'asc' | 'desc';
  maxDistanceKm: number | null;
  /** 标签筛选命中的 drive_id 列表；null 表示不按标签过滤 */
  tagDriveIds: readonly number[] | null;
  /** 搜索关键词 LIKE 模式（已转义 % _ 反斜杠），null 表示不过滤 */
  searchPattern: string | null;
}

export async function selectDriveRows(params: DriveListParams): Promise<DriveRow[]> {
  const sql = loadSql('drive/drive-list.sql');
  return readOnlyQuery<DriveRow>(
    sql,
    [
      params.carId,
      toUtcTimestamp(params.from),
      toUtcTimestamp(params.to),
      params.limit,
      params.offset,
      params.sortField,
      params.sortDirection,
      params.maxDistanceKm,
      params.tagDriveIds === null ? null : [...params.tagDriveIds],
      params.searchPattern,
    ],
    { carId: params.carId, from: params.from, to: params.to },
    { kind: 'interactive', maxRows: params.limit },
  );
}

export async function selectDriveCount(
  carId: number,
  from: Date,
  to: Date,
  maxDistanceKm: number | null,
  tagDriveIds: readonly number[] | null,
  searchPattern: string | null,
): Promise<DriveCountRow | null> {
  const rows = await readOnlyQuery<DriveCountRow>(
    loadSql('drive/drive-count.sql'),
    [
      carId,
      toUtcTimestamp(from),
      toUtcTimestamp(to),
      maxDistanceKm,
      tagDriveIds === null ? null : [...tagDriveIds],
      searchPattern,
    ],
    { carId, from, to },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? null;
}

export async function selectDriveEnergy(
  driveIds: readonly number[],
  carId: number,
  from: Date,
  to: Date,
): Promise<DriveEnergyRow[]> {
  if (driveIds.length === 0) return [];
  // 时间窗向后放宽 6 小时，覆盖跨过 to 边界的行程尾部采样
  const widenedTo = new Date(to.getTime() + 6 * 60 * 60 * 1000);
  return readOnlyQuery<DriveEnergyRow>(
    loadSql('drive/drive-energy.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(widenedTo), [...driveIds]],
    { carId, from, to: widenedTo, driveIds },
    { kind: 'report' },
  );
}

export async function selectDrivesByIds(
  carId: number,
  driveIds: readonly number[],
): Promise<DriveRow[]> {
  if (driveIds.length === 0) return [];
  return readOnlyQuery<DriveRow>(
    loadSql('drive/drive-compare.sql'),
    [carId, [...driveIds]],
    { carId, driveIds },
    { kind: 'interactive', maxRows: driveIds.length },
  );
}

export async function selectSimilarDrives(
  carId: number,
  driveId: number,
  limit: number,
): Promise<DriveSimilarRow[]> {
  return readOnlyQuery<DriveSimilarRow>(
    loadSql('drive/drive-similar.sql'),
    [carId, driveId, limit],
    { carId, driveId },
    { kind: 'interactive', maxRows: limit },
  );
}

export async function selectDriveById(carId: number, driveId: number): Promise<DriveRow | null> {
  const rows = await readOnlyQuery<DriveRow>(
    loadSql('drive/drive-detail.sql'),
    [carId, driveId],
    { carId, driveId },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? null;
}

export async function selectDrivePositions(
  carId: number,
  driveId: number,
  from: Date,
  to: Date,
  limit: number,
): Promise<DrivePositionsRow | null> {
  const rows = await readOnlyQuery<DrivePositionsRow>(
    loadSql('drive/drive-positions.sql'),
    [carId, driveId, toUtcTimestamp(from), toUtcTimestamp(to), limit],
    { carId, driveId, from, to },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? null;
}

const DRIVING_EVENTS_LIMIT = 60;

/** 驾驶行为聚合（原始采样 SQL 聚合；阈值来自 shared 常量，与 metric.driving 同口径，见 ADR-0006） */
export async function selectDrivingSummary(
  carId: number,
  driveId: number,
  from: Date,
  to: Date,
): Promise<DriveDrivingSummaryRow> {
  const rows = await readOnlyQuery<DriveDrivingSummaryRow>(
    loadSql('drive/drive-driving-summary.sql'),
    [
      carId,
      driveId,
      toUtcTimestamp(from),
      toUtcTimestamp(to),
      MAX_ACCEL_SAMPLE_GAP_S,
      HARD_ACCEL_G * GRAVITY_MPS2,
      HARD_BRAKE_G * GRAVITY_MPS2,
      OVERSPEED_KMH,
      DRIVING_EVENT_CONFIRM_SAMPLES,
    ],
    { carId, driveId, from, to },
    { kind: 'interactive', maxRows: 1 },
  );
  return (
    rows[0] ?? {
      moving_sec: 0,
      overspeed_sec: 0,
      idle_sec: 0,
      hard_accel_count: 0,
      hard_brake_count: 0,
    }
  );
}

export async function selectDrivingEvents(
  carId: number,
  driveId: number,
  from: Date,
  to: Date,
  startEpochSec: number,
): Promise<DriveDrivingEventRow[]> {
  return readOnlyQuery<DriveDrivingEventRow>(
    loadSql('drive/drive-driving-events.sql'),
    [
      carId,
      driveId,
      toUtcTimestamp(from),
      toUtcTimestamp(to),
      MAX_ACCEL_SAMPLE_GAP_S,
      HARD_ACCEL_G * GRAVITY_MPS2,
      HARD_BRAKE_G * GRAVITY_MPS2,
      startEpochSec,
      DRIVING_EVENTS_LIMIT,
      DRIVING_EVENT_CONFIRM_SAMPLES,
    ],
    { carId, driveId, from, to },
    { kind: 'interactive', maxRows: DRIVING_EVENTS_LIMIT },
  );
}

/* ============================ app.drive_annotations（ADR-0009，app schema 可读写） ============================ */

export async function selectDriveIdsByTag(tag: string) {
  return getPrisma().driveAnnotation.findMany({
    where: { tags: { has: tag } },
    select: { driveId: true },
  });
}

export async function selectAnnotations(driveIds: readonly number[]) {
  if (driveIds.length === 0) return [];
  return getPrisma().driveAnnotation.findMany({
    where: { driveId: { in: [...driveIds] } },
  });
}

export async function selectAnnotation(driveId: number) {
  return getPrisma().driveAnnotation.findUnique({ where: { driveId } });
}

export async function listAnnotations() {
  return getPrisma().driveAnnotation.findMany({ select: { driveId: true, tags: true } });
}

export async function upsertAnnotation(
  driveId: number,
  data: { tags: string[]; note: string | null },
) {
  return getPrisma().driveAnnotation.upsert({
    where: { driveId },
    create: { driveId, tags: data.tags, note: data.note },
    update: { tags: data.tags, note: data.note },
  });
}

export async function deleteAnnotation(driveId: number): Promise<number> {
  const result = await getPrisma().driveAnnotation.deleteMany({ where: { driveId } });
  return result.count;
}

/* ============================ app.drive_tracks（轨迹预计算快照，ADR-0015） ============================ */

export async function selectTrackSignature(
  carId: number,
  driveId: number,
): Promise<DriveTrackSignatureRow> {
  const rows = await readOnlyQuery<DriveTrackSignatureRow>(
    loadSql('sync/drive-track-signature.sql'),
    [carId, driveId],
    { carId, driveId },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? { position_count: 0, max_position_id: 0, last_position_utc: null };
}

export async function selectDriveTrackCache(driveId: number) {
  return getPrisma().driveTrack.findUnique({ where: { driveId } });
}

export async function saveDriveTrackCache(
  driveId: number,
  carId: number,
  signature: string,
  payload: Record<string, unknown>,
) {
  const data = { carId, signature, payload: payload as Prisma.InputJsonValue };
  return getPrisma().driveTrack.upsert({
    where: { driveId },
    create: { driveId, ...data },
    update: data,
  });
}
