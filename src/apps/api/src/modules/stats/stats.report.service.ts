import {
  DISPLAY_TIMEZONE,
  ERROR_CODES,
  type ChargeListItem,
  type DriveListItem,
  type ReportPeriodInfo,
  type StatsReportCharge,
  type StatsReportCost,
  type StatsReportDrive,
  type StatsReportRankedDrive,
  type StatsReportResponse,
  type StatsReportState,
  type StatsReportTempBucket,
  type StatsTrendPoint,
  type StatsTrendResponse,
} from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import {
  getPreviousPeriodRange,
  getShanghaiPeriodRange,
  listDateStrings,
  pickAddressLabel,
  roundTo,
  shanghaiDateString,
  shiftDateString,
  toIsoOrNull,
  toNumberOrNull,
  type PeriodRange,
} from '../../common/utils/index.js';
import { CACHE_TTL_MS, buildCacheKey, cached, type CacheOptions } from '../../infra/cache/index.js';
import { getCarSummary } from '../car/index.js';
import { listCharges } from '../charge/index.js';
import { getAppOverrideMap, getAppTouCostMap, resolveCostInfo } from '../charging-cost/index.js';
import { listDrives } from '../drive/index.js';
import {
  computeCarbonSaved,
  computeCostPerKm,
  computeEnergyConsumption,
  computeFuelEquivalent,
  computeIdleHours,
  computeOnlineRate,
  secondsToHours,
} from '../metric/index.js';
import { buildChargesCsv, buildDrivesCsv } from './stats.export.js';
import { percentChange, toPeriodInfo } from './stats.report.js';
import * as statsRepository from './stats.repository.js';
import { aggregateTrend, type DailyTrendInput } from './stats.trend.js';
import type {
  CostSummaryRow,
  ExportQuery,
  RankedDriveRow,
  ReportQuery,
  TrendQuery,
} from './stats.types.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_EXPORT_ROWS = 5000;
const EXPORT_PAGE_SIZE = 100;

function startOfDay(date: Date): Date {
  return new Date(`${shanghaiDateString(date)}T00:00:00+08:00`);
}

function parseRange(fromIso: string, toIso: string): { from: Date; to: Date } {
  const from = new Date(fromIso);
  const to = new Date(toIso);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from.getTime() > to.getTime()) {
    throw new AppError(ERROR_CODES.INVALID_RANGE, 'from 不能晚于 to', 400);
  }
  return { from, to };
}

// ============================ 能耗 / 里程趋势 ============================

export async function getTrend(
  carId: number,
  query: TrendQuery,
  options: CacheOptions = {},
): Promise<StatsTrendResponse> {
  await getCarSummary(carId);
  const now = new Date();
  const requestedTo = query.to ? new Date(query.to) : now;
  // 趋势只展示到当前时刻：周期查询传入的未来结束时间会被截断，避免出现未来日期的空柱（ADR-0016）
  const to = requestedTo.getTime() > now.getTime() ? now : requestedTo;
  const from = query.from ? new Date(query.from) : startOfDay(new Date(to.getTime() - 29 * DAY_MS));
  if (from.getTime() > to.getTime()) {
    throw new AppError(ERROR_CODES.INVALID_RANGE, 'from 不能晚于 to', 400);
  }

  const key = buildCacheKey(
    'stats',
    'trend',
    carId,
    from.toISOString(),
    to.toISOString(),
    query.granularity,
  );
  return cached(key, CACHE_TTL_MS.stats, options.bypassCache, async () => {
    const [dailyRows, energyRows] = await Promise.all([
      statsRepository.selectDailyDistance(carId, from, to),
      statsRepository.selectEnergyTrend(carId, from, to),
    ]);
    const dailyMap = new Map(dailyRows.map((row) => [row.day, row]));
    const energyMap = new Map(energyRows.map((row) => [row.day, row.net_kwh]));

    const fromDay = shanghaiDateString(from);
    const lastInstant = new Date(Math.max(from.getTime(), to.getTime() - 1));
    const toDay = shanghaiDateString(lastInstant);
    const days = listDateStrings(fromDay, shiftDateString(toDay, 1));

    const daily: DailyTrendInput[] = days.map((day) => {
      const row = dailyMap.get(day);
      return {
        day,
        km: row?.km ?? 0,
        energyKwh: energyMap.get(day) ?? null,
        avgTempC: row?.avg_temp_c ?? null,
      };
    });

    const points: StatsTrendPoint[] = aggregateTrend(daily, query.granularity);
    return {
      carId,
      timezone: DISPLAY_TIMEZONE,
      granularity: query.granularity,
      from: from.toISOString(),
      to: to.toISOString(),
      points,
    };
  });
}

// ============================ 周报 / 月报 ============================

interface PeriodLoad {
  drive: StatsReportDrive;
  charge: StatsReportCharge;
  state: StatsReportState;
  ranked: StatsReportRankedDrive[];
  costRows: CostSummaryRow[];
}

function mapRankedDrive(row: RankedDriveRow): StatsReportRankedDrive {
  return {
    driveId: row.drive_id,
    role: row.role,
    startDate: toIsoOrNull(row.start_date_utc) ?? new Date(0).toISOString(),
    distanceKm: roundTo(row.distance ?? 0, 2),
    durationMin: row.duration_min,
    consumptionWhKm: roundTo(row.consumption_wh_km, 1),
    startAddress: pickAddressLabel({
      name: row.start_address_name,
      road: row.start_address_road,
      county: row.start_address_county,
      city: row.start_address_city,
      display: row.start_address_display,
    }),
    endAddress: pickAddressLabel({
      name: row.end_address_name,
      road: row.end_address_road,
      county: row.end_address_county,
      city: row.end_address_city,
      display: row.end_address_display,
    }),
  };
}

async function loadPeriod(carId: number, range: PeriodRange): Promise<PeriodLoad> {
  const effectiveEnd = new Date(Math.min(Date.now(), range.end.getTime()));
  const [driveRow, energyRow, chargeRow, stateRow, rankedRows, costRows] = await Promise.all([
    statsRepository.selectDriveSummary(carId, range.start, range.end),
    statsRepository.selectEnergySummary(carId, range.start, range.end),
    statsRepository.selectChargeSummary(carId, range.start, range.end),
    statsRepository.selectStatesSummary(carId, range.start, effectiveEnd),
    statsRepository.selectRankedDrives(carId, range.start, range.end),
    statsRepository.selectCostSummary(carId, range.start, range.end),
  ]);

  const energyKwh = energyRow.net_energy_kwh > 0 ? roundTo(energyRow.net_energy_kwh, 2) : null;
  const drive: StatsReportDrive = {
    km: roundTo(driveRow.total_km, 1),
    trips: driveRow.trips,
    minutes: driveRow.total_minutes,
    energyKwh,
    avgConsumptionWhKm:
      energyKwh !== null
        ? computeEnergyConsumption({ totalKwh: energyKwh, totalKm: driveRow.total_km })
        : null,
    avgSpeedKmh:
      driveRow.total_minutes > 0
        ? roundTo(driveRow.total_km / (driveRow.total_minutes / 60), 1)
        : null,
    ascentM: driveRow.total_ascent_m,
    descentM: driveRow.total_descent_m,
    avgOutsideTempC: toNumberOrNull(driveRow.avg_outside_temp_c),
  };

  const charge: StatsReportCharge = {
    count: chargeRow.charge_count,
    energyAddedKwh: roundTo(chargeRow.energy_added_kwh, 2),
    dcCount: chargeRow.dc_count,
  };

  const totalSec = stateRow.online_sec + stateRow.offline_sec + stateRow.asleep_sec;
  const state: StatsReportState = {
    metricId: 'state.online_rate',
    onlineRatePct: computeOnlineRate({ onlineSec: stateRow.online_sec, totalSec }),
    onlineHours: secondsToHours(stateRow.online_sec),
    idleHours: computeIdleHours({ offlineSec: stateRow.offline_sec }),
    asleepHours: secondsToHours(stateRow.asleep_sec),
    note: stateRow.asleep_sec === 0 ? 'ASLEEP_APPROX_OFFLINE' : null,
  };

  return { drive, charge, state, ranked: rankedRows.map(mapRankedDrive), costRows };
}

async function buildCostStats(
  costRows: readonly CostSummaryRow[],
  overrides: Awaited<ReturnType<typeof getAppOverrideMap>>,
  appTouMap: Awaited<ReturnType<typeof getAppTouCostMap>>,
  totalKm: number,
): Promise<StatsReportCost> {
  let totalCost = 0;
  let priced = 0;
  let unpriced = 0;
  for (const row of costRows) {
    const override = overrides.get(row.id);
    const info = resolveCostInfo({
      appOverrideCost: override?.totalCost ?? null,
      teslamateOverrideCost: toNumberOrNull(row.teslamate_override_cost),
      appTouCost: appTouMap.get(row.id)?.amountYuan ?? null,
      touCost: toNumberOrNull(row.cost_tou),
      baseCost: toNumberOrNull(row.base_cost),
    });
    if (info.amountYuan !== null) {
      totalCost += info.amountYuan;
      priced += 1;
    } else {
      unpriced += 1;
    }
  }
  const totalCostYuan = priced > 0 ? roundTo(totalCost, 2) : null;
  return {
    metricId: 'cost.per_km',
    totalCostYuan,
    pricedCharges: priced,
    unpricedCharges: unpriced,
    costPerKm: computeCostPerKm({ totalCostYuan, totalKm }),
    note: priced === 0 ? 'RATE_NOT_CONFIGURED' : unpriced > 0 ? 'PARTIAL' : null,
  };
}

export async function getReport(
  carId: number,
  query: ReportQuery,
  options: CacheOptions = {},
): Promise<StatsReportResponse> {
  await getCarSummary(carId);
  const range = getShanghaiPeriodRange(query.period, query.date);
  const previousRange = getPreviousPeriodRange(range, new Date());

  const key = buildCacheKey('stats', 'report', carId, range.kind, range.key);
  return cached(key, CACHE_TTL_MS.report, options.bypassCache, async () => {
    const [current, previous] = await Promise.all([
      loadPeriod(carId, range),
      loadPeriod(carId, previousRange),
    ]);
    const costIds = current.costRows.map((row) => row.id);
    const [overrides, appTouMap, tempRows] = await Promise.all([
      getAppOverrideMap(costIds),
      getAppTouCostMap(carId, costIds),
      statsRepository.selectTempConsumption(carId, range.start, range.end),
    ]);
    const cost = await buildCostStats(current.costRows, overrides, appTouMap, current.drive.km);
    const fuel = computeFuelEquivalent({
      totalKm: current.drive.km,
      electricityCostYuan: cost.totalCostYuan,
    });
    const tempBuckets: StatsReportTempBucket[] = tempRows.map((row) => {
      const totalEnergyKwh = roundTo(row.total_energy_kwh, 2);
      return {
        bucket: row.bucket,
        trips: row.trips,
        totalKm: roundTo(row.total_km, 1),
        totalEnergyKwh,
        consumptionWhKm: computeEnergyConsumption({
          totalKwh: totalEnergyKwh,
          totalKm: row.total_km,
        }),
      };
    });
    const tempIncludedTrips = tempBuckets.reduce((sum, bucket) => sum + bucket.trips, 0);

    const period: ReportPeriodInfo = toPeriodInfo(range);
    return {
      carId,
      timezone: DISPLAY_TIMEZONE,
      generatedAt: new Date().toISOString(),
      period,
      previousPeriod: toPeriodInfo(previousRange),
      drive: current.drive,
      previousDrive: previous.drive,
      compare: {
        kmPct: percentChange(current.drive.km, previous.drive.km),
        tripsPct: percentChange(current.drive.trips, previous.drive.trips),
        energyPct: percentChange(current.drive.energyKwh, previous.drive.energyKwh),
        consumptionPct: percentChange(
          current.drive.avgConsumptionWhKm,
          previous.drive.avgConsumptionWhKm,
        ),
      },
      charge: current.charge,
      previousCharge: previous.charge,
      cost,
      fuelEquivalent: {
        metricId: 'cost.fuel_equivalent',
        ...fuel,
        note: cost.totalCostYuan === null ? 'RATE_NOT_CONFIGURED' : null,
      },
      carbon: { metricId: 'carbon.saved', kg: computeCarbonSaved({ totalKm: current.drive.km }) },
      state: current.state,
      tempConsumption: {
        metricId: 'energy.consumption',
        buckets: tempBuckets,
        tripsExcluded: Math.max(0, current.drive.trips - tempIncludedTrips),
      },
      ranked: current.ranked,
    };
  });
}

// ============================ CSV 导出 ============================

async function collectAllDrives(carId: number, from: Date, to: Date): Promise<DriveListItem[]> {
  const items: DriveListItem[] = [];
  for (let page = 1; page <= Math.ceil(MAX_EXPORT_ROWS / EXPORT_PAGE_SIZE); page += 1) {
    const result = await listDrives(
      {
        carId,
        from: from.toISOString(),
        to: to.toISOString(),
        page,
        pageSize: EXPORT_PAGE_SIZE,
        sort: 'startDate:asc',
      },
      { bypassCache: true },
    );
    items.push(...result.items);
    if (page >= result.page.totalPages || items.length >= MAX_EXPORT_ROWS) break;
  }
  return items.slice(0, MAX_EXPORT_ROWS);
}

async function collectAllCharges(carId: number, from: Date, to: Date): Promise<ChargeListItem[]> {
  const items: ChargeListItem[] = [];
  for (let page = 1; page <= Math.ceil(MAX_EXPORT_ROWS / EXPORT_PAGE_SIZE); page += 1) {
    const result = await listCharges(
      { carId, from: from.toISOString(), to: to.toISOString(), page, pageSize: EXPORT_PAGE_SIZE },
      { bypassCache: true },
    );
    items.push(...result.items);
    if (page >= result.page.totalPages || items.length >= MAX_EXPORT_ROWS) break;
  }
  return items.slice(0, MAX_EXPORT_ROWS);
}

export async function exportDrivesCsv(
  query: ExportQuery,
): Promise<{ filename: string; csv: string }> {
  await getCarSummary(query.carId);
  const { from, to } = parseRange(query.from, query.to);
  const items = await collectAllDrives(query.carId, from, to);
  return {
    filename: `drives-${shanghaiDateString(from)}_${shanghaiDateString(new Date(to.getTime() - 1))}.csv`,
    csv: buildDrivesCsv(items),
  };
}

export async function exportChargesCsv(
  query: ExportQuery,
): Promise<{ filename: string; csv: string }> {
  await getCarSummary(query.carId);
  const { from, to } = parseRange(query.from, query.to);
  const items = await collectAllCharges(query.carId, from, to);
  return {
    filename: `charges-${shanghaiDateString(from)}_${shanghaiDateString(new Date(to.getTime() - 1))}.csv`,
    csv: buildChargesCsv(items),
  };
}
