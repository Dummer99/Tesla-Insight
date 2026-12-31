import {
  DISPLAY_TIMEZONE,
  type SyncRefreshResponse,
  type SyncStateItem,
  type SyncStatusResponse,
} from '@tesla-insight/shared';
import { roundTo, toIsoOrNull, toUtcTimestamp } from '../../common/utils/index.js';
import { cache, getRedisCacheStatus } from '../../infra/cache/index.js';
import { logger } from '../../infra/logger/index.js';
import { getPrisma } from '../../infra/prisma/index.js';
import { loadSql, readOnlyQuery } from '../../infra/teslamate/index.js';

/**
 * 同步任务与物化快照（ADR-0015）：
 * - 角色分离下 tesla_app 无 public 表 SELECT 权限，无法在 app schema 建立读取 public 的 PG 物化视图；
 *   因此以 app.mv_daily_stats / app.mv_hourly_stats 快照表承载，由本模块通过只读连接聚合后刷新；
 * - sync_state 记录 mv_refresh / battery_snapshot / alert_eval 任务状态；
 * - 提供 /sync/status 与 /sync/refresh 诊断与手动刷新。
 */

const MV_HISTORY_START = new Date('2000-01-01T00:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

interface MvDailyRow {
  day: string;
  trips: number;
  distance_km: number;
  drive_minutes: number;
  charge_count: number;
  charge_energy_kwh: number;
  dc_count: number;
}

interface MvHourlyRow {
  day: string;
  hour: number;
  trip_count: number;
  distance_km: number;
  charge_count: number;
  charge_energy_kwh: number;
}

export type SyncTaskName = 'mv_refresh' | 'battery_snapshot' | 'alert_eval';

export interface SyncStateInput {
  task: SyncTaskName;
  carId?: number | null;
  status: 'success' | 'failed' | 'running';
  message?: string | null;
  durationMs?: number | null;
  cursor?: string | null;
}

/** 记录任务状态（失败仅告警不抛出，避免影响主流程） */
export async function recordSyncState(input: SyncStateInput): Promise<void> {
  const key = `${input.task}:${input.carId ?? 'global'}`;
  const now = new Date();
  try {
    const prisma = getPrisma();
    const existing = await prisma.syncState.findUnique({ where: { key } });
    const lastSuccessAt = input.status === 'success' ? now : (existing?.lastSuccessAt ?? null);
    const data = {
      task: input.task,
      carId: input.carId ?? null,
      status: input.status,
      message: input.message ? input.message.slice(0, 255) : null,
      durationMs: input.durationMs ?? null,
      cursor: input.cursor ? input.cursor.slice(0, 128) : null,
      lastSuccessAt,
    };
    await prisma.syncState.upsert({
      where: { key },
      create: { key, ...data },
      update: data,
    });
  } catch (error) {
    logger.warn({ err: error, task: input.task }, 'record sync state failed');
  }
}

async function fetchMvRows(carId: number): Promise<{ daily: MvDailyRow[]; hourly: MvHourlyRow[] }> {
  const to = new Date(Date.now() + DAY_MS);
  const fromUtc = toUtcTimestamp(MV_HISTORY_START);
  const toUtc = toUtcTimestamp(to);
  const scope = { carId, from: MV_HISTORY_START, to };
  const [daily, hourly] = await Promise.all([
    readOnlyQuery<MvDailyRow>(loadSql('sync/mv-daily.sql'), [carId, fromUtc, toUtc], scope, {
      kind: 'report',
      maxRows: 5000,
    }),
    readOnlyQuery<MvHourlyRow>(loadSql('sync/mv-hourly.sql'), [carId, fromUtc, toUtc], scope, {
      kind: 'report',
      maxRows: 5000,
    }),
  ]);
  return { daily, hourly };
}

/** 刷新某车辆的物化快照（全量重建 app.mv_daily_stats / app.mv_hourly_stats） */
export async function refreshMaterializedViews(carId: number): Promise<SyncRefreshResponse> {
  const startedAt = Date.now();
  try {
    const refreshedAt = new Date();
    const { daily, hourly } = await fetchMvRows(carId);
    const prisma = getPrisma();
    await prisma.$transaction(async (tx) => {
      await tx.mvDailyStat.deleteMany({ where: { carId } });
      await tx.mvHourlyStat.deleteMany({ where: { carId } });
      if (daily.length > 0) {
        await tx.mvDailyStat.createMany({
          data: daily.map((row) => ({
            carId,
            day: row.day,
            trips: row.trips,
            distanceKm: roundTo(row.distance_km, 1),
            driveMinutes: row.drive_minutes,
            chargeCount: row.charge_count,
            chargeEnergyKwh: roundTo(row.charge_energy_kwh, 2),
            dcCount: row.dc_count,
            refreshedAt,
          })),
        });
      }
      if (hourly.length > 0) {
        await tx.mvHourlyStat.createMany({
          data: hourly.map((row) => ({
            carId,
            day: row.day,
            hour: row.hour,
            tripCount: row.trip_count,
            distanceKm: roundTo(row.distance_km, 1),
            chargeCount: row.charge_count,
            chargeEnergyKwh: roundTo(row.charge_energy_kwh, 2),
            refreshedAt,
          })),
        });
      }
    });
    const durationMs = Date.now() - startedAt;
    await recordSyncState({
      task: 'mv_refresh',
      carId,
      status: 'success',
      message: `daily ${daily.length} · hourly ${hourly.length}`,
      durationMs,
      cursor: refreshedAt.toISOString(),
    });
    cache.invalidatePrefix('insight:stats:');
    cache.invalidatePrefix('insight:overview:');
    return {
      carId,
      dailyRows: daily.length,
      hourlyRows: hourly.length,
      durationMs,
      refreshedAt: refreshedAt.toISOString(),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : '物化快照刷新失败';
    await recordSyncState({
      task: 'mv_refresh',
      carId,
      status: 'failed',
      message,
      durationMs: Date.now() - startedAt,
    });
    throw error;
  }
}

function mapSyncState(row: {
  key: string;
  task: string;
  carId: number | null;
  status: string;
  message: string | null;
  durationMs: number | null;
  lastSuccessAt: Date | null;
  updatedAt: Date;
}): SyncStateItem {
  return {
    key: row.key,
    task: row.task,
    carId: row.carId,
    status: row.status,
    message: row.message,
    durationMs: row.durationMs,
    lastSuccessAt: toIsoOrNull(row.lastSuccessAt),
    updatedAt: toIsoOrNull(row.updatedAt) ?? new Date(0).toISOString(),
  };
}

export async function getSyncStatus(carId: number): Promise<SyncStatusResponse> {
  const prisma = getPrisma();
  const [rows, dailyRows, hourlyRows, latestDaily] = await Promise.all([
    prisma.syncState.findMany({
      where: { OR: [{ carId }, { carId: null }] },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.mvDailyStat.count({ where: { carId } }),
    prisma.mvHourlyStat.count({ where: { carId } }),
    prisma.mvDailyStat.findFirst({
      where: { carId },
      orderBy: { refreshedAt: 'desc' },
      select: { refreshedAt: true },
    }),
  ]);
  const redis = getRedisCacheStatus();
  return {
    carId,
    timezone: DISPLAY_TIMEZONE,
    materialized: {
      dailyRows,
      hourlyRows,
      refreshedAt: toIsoOrNull(latestDaily?.refreshedAt ?? null),
    },
    cache: {
      redisConfigured: redis.configured,
      redisReady: redis.ready,
      driver: redis.ready ? 'redis' : 'memory',
    },
    items: rows.map(mapSyncState),
  };
}

/** 读取物化日快照（[fromDay, toDay) 本地日）；无数据返回 null，调用方回退实时查询 */
export async function getMvDailyRange(
  carId: number,
  fromDay: string,
  toDay: string,
): Promise<Array<{ day: string; km: number }> | null> {
  try {
    const rows = await getPrisma().mvDailyStat.findMany({
      where: { carId, day: { gte: fromDay, lt: toDay } },
      select: { day: true, distanceKm: true },
    });
    if (rows.length === 0) return null;
    return rows.map((row) => ({ day: row.day, km: row.distanceKm }));
  } catch (error) {
    logger.warn({ err: error }, 'read mv daily stats failed');
    return null;
  }
}
