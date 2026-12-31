import { DISPLAY_TIMEZONE, type OverviewAlert, type OverviewResponse } from '@tesla-insight/shared';
import {
  getShanghaiDayRange,
  roundTo,
  shanghaiDateString,
  shiftDateString,
  toIsoOrNull,
  toIsoUtc,
} from '../../common/utils/index.js';
import { CACHE_TTL_MS, buildCacheKey, cached, type CacheOptions } from '../../infra/cache/index.js';
import { listCharges } from '../charge/index.js';
import { getCostConfigStatus } from '../charging-cost/index.js';
import { getMvDailyRange } from '../sync/index.js';
import { listDrives } from '../drive/index.js';
import { computeEnergyConsumption } from '../metric/index.js';
import * as statsRepository from './stats.repository.js';
import { buildDayTimeline, type RawTimelineSegment, type TimelineKind } from './stats.timeline.js';

const TIMELINE_STATES = new Set<TimelineKind>(['online', 'offline', 'asleep']);

/** 优先读取物化日快照（app.mv_daily_stats）；快照为空时回退实时只读查询 */
async function loadDailyRows(
  carId: number,
  weekStart: Date,
  dayEnd: Date,
  dayDate: string,
): Promise<Array<{ day: string; km: number }>> {
  const mvRows = await getMvDailyRange(
    carId,
    shanghaiDateString(weekStart),
    shiftDateString(dayDate, 1),
  );
  if (mvRows) return mvRows;
  return statsRepository.selectDailyDistance(carId, weekStart, dayEnd);
}

async function loadOverview(
  carId: number,
  dateStr: string | undefined,
  options: CacheOptions,
): Promise<OverviewResponse> {
  const day = getShanghaiDayRange(dateStr);
  const weekStart = getShanghaiDayRange(shiftDateString(day.date, -6)).start;
  const fortnightStart = getShanghaiDayRange(shiftDateString(day.date, -13)).start;
  const dayIsoStart = toIsoUtc(day.start);
  const dayIsoEnd = toIsoUtc(day.end);
  const fortnightIsoStart = toIsoUtc(fortnightStart);
  const now = new Date();

  const [
    todayDrive,
    weekDrive,
    fortnightDrive,
    energySummary,
    todayChargeSummary,
    stateRows,
    costStatus,
    drivesToday,
    chargesToday,
    recentDrives,
    recentCharges,
    dailyRows,
  ] = await Promise.all([
    statsRepository.selectDriveSummary(carId, day.start, day.end),
    statsRepository.selectDriveSummary(carId, weekStart, day.end),
    statsRepository.selectDriveSummary(carId, fortnightStart, day.end),
    statsRepository.selectEnergySummary(carId, fortnightStart, day.end),
    statsRepository.selectChargeSummary(carId, day.start, day.end),
    statsRepository.selectStatesOverlap(carId, day.start, day.end),
    getCostConfigStatus(options),
    listDrives(
      {
        carId,
        from: dayIsoStart,
        to: dayIsoEnd,
        page: 1,
        pageSize: 100,
        sort: 'startDate:desc',
      },
      options,
    ),
    listCharges({ carId, from: dayIsoStart, to: dayIsoEnd, page: 1, pageSize: 100 }, options),
    listDrives(
      {
        carId,
        from: fortnightIsoStart,
        to: dayIsoEnd,
        page: 1,
        pageSize: 3,
        sort: 'startDate:desc',
      },
      options,
    ),
    listCharges({ carId, from: fortnightIsoStart, to: dayIsoEnd, page: 1, pageSize: 1 }, options),
    loadDailyRows(carId, weekStart, day.end, day.date),
  ]);

  // 今日状态时间轴：车辆状态 + 行程 + 充电，按优先级合成
  const timelineSegments: RawTimelineSegment[] = [];
  for (const row of stateRows) {
    const startMs = new Date(toIsoOrNull(row.start_date_utc) ?? 0).getTime();
    const endIso = toIsoOrNull(row.end_date_utc);
    const endMs = endIso ? new Date(endIso).getTime() : Math.min(now.getTime(), day.end.getTime());
    if (TIMELINE_STATES.has(row.state as TimelineKind)) {
      timelineSegments.push({ kind: row.state as TimelineKind, startMs, endMs });
    }
  }
  for (const drive of drivesToday.items) {
    timelineSegments.push({
      kind: 'drive',
      startMs: new Date(drive.startDate).getTime(),
      endMs: new Date(drive.endDate ?? toIsoUtc(now)).getTime(),
    });
  }
  for (const charge of chargesToday.items) {
    timelineSegments.push({
      kind: 'charge',
      startMs: new Date(charge.startDate).getTime(),
      endMs: new Date(charge.endDate ?? toIsoUtc(now)).getTime(),
    });
  }
  const statusTimeline = buildDayTimeline(day.start.getTime(), day.end.getTime(), timelineSegments);

  // 今日费用：仅在所有已结算充电均解析出费用时求和，否则保持 null（禁止伪造 0 元）
  const knownCosts = chargesToday.items
    .map((item) => item.cost.amountYuan)
    .filter((value): value is number => value !== null);
  const todayCostYuan =
    knownCosts.length > 0
      ? roundTo(
          knownCosts.reduce((sum, value) => sum + value, 0),
          2,
        )
      : null;

  // 近 7 日每日里程（缺失日补 0）
  const dailyMap = new Map(dailyRows.map((row) => [row.day, row.km]));
  const daily = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDateString(day.date, index - 6);
    return { day: date, km: roundTo(dailyMap.get(date) ?? 0, 1) };
  });

  const energyKwh =
    energySummary.net_energy_kwh > 0 ? roundTo(energySummary.net_energy_kwh, 2) : null;
  const avgConsumptionWhKm =
    energyKwh !== null
      ? computeEnergyConsumption({ totalKwh: energyKwh, totalKm: fortnightDrive.total_km })
      : null;
  const avgSpeedKmh =
    fortnightDrive.total_minutes > 0
      ? roundTo(fortnightDrive.total_km / (fortnightDrive.total_minutes / 60), 1)
      : null;

  const alerts: OverviewAlert[] = [];
  if (todayChargeSummary.ongoing_count > 0) {
    alerts.push({
      code: 'CHARGE_IN_PROGRESS',
      severity: 'warn',
      text: `${todayChargeSummary.ongoing_count} 条充电记录未闭环`,
    });
  }
  if (!costStatus.configured) {
    alerts.push({ code: 'RATE_NOT_CONFIGURED', severity: 'warn', text: '分时电价未配置' });
  }
  if (costStatus.geofenceCount === 0) {
    alerts.push({
      code: 'GEOFENCE_EMPTY',
      severity: 'info',
      text: '地理围栏未配置，起终点显示为地址',
    });
  }
  alerts.push({
    code: 'SOH_NOT_READY',
    severity: 'info',
    text: 'SOH 样本不足，电池健康将在阶段二期开启',
  });

  return {
    carId,
    timezone: DISPLAY_TIMEZONE,
    generatedAt: toIsoUtc(now),
    today: {
      km: roundTo(todayDrive.total_km, 1),
      trips: todayDrive.trips,
      minutes: todayDrive.total_minutes,
      chargedKwh: roundTo(todayChargeSummary.energy_added_kwh, 2),
      chargeCount: todayChargeSummary.charge_count,
      costYuan: todayCostYuan,
    },
    last7d: { km: roundTo(weekDrive.total_km, 1), trips: weekDrive.trips },
    last14d: {
      km: roundTo(fortnightDrive.total_km, 1),
      trips: fortnightDrive.trips,
      hours: roundTo(fortnightDrive.total_minutes / 60, 1),
      energyKwh,
      avgConsumptionWhKm,
      avgSpeedKmh,
      ascentM: fortnightDrive.total_ascent_m,
      descentM: fortnightDrive.total_descent_m,
    },
    daily,
    recentDrives: recentDrives.items,
    recentCharge: recentCharges.items[0] ?? null,
    statusTimeline,
    alerts: alerts.slice(0, 3),
  };
}

export async function getOverview(
  carId: number,
  dateStr?: string,
  options: CacheOptions = {},
): Promise<OverviewResponse> {
  const key = buildCacheKey('stats', 'overview', carId, dateStr ?? shanghaiDateString());
  return cached(key, CACHE_TTL_MS.todayOverview, options.bypassCache, () =>
    loadOverview(carId, dateStr, options),
  );
}
