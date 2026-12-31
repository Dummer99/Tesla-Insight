import {
  DISPLAY_TIMEZONE,
  MAX_RAW_ROWS,
  type ChargeAnalysisHourBucket,
  type ChargeAnalysisResponse,
  type ChargeDetail,
  type ChargeListResponse,
  type ChargeSample,
  type ChargeType,
} from '@tesla-insight/shared';
import { parsePagination, toTimeRange } from '../../common/http/index.js';
import {
  lttbIndices,
  pickAddressLabel,
  roundTo,
  toIsoOrNull,
  toNumberOrNull,
} from '../../common/utils/index.js';
import { CACHE_TTL_MS, buildCacheKey, cached, type CacheOptions } from '../../infra/cache/index.js';
import { getAppOverrideMap, getAppTouCostMap, getCostDetail } from '../charging-cost/index.js';
import {
  computeChargingAvgPower,
  computeChargingLossRate,
  computeChargingPeakPower,
} from '../metric/index.js';
import { chargeNotFound } from './charge.errors.js';
import { mapChargeListRow } from './charge.mapper.js';
import * as chargeRepository from './charge.repository.js';
import type { ChargeAnalysisQuery, ChargeListQuery, ChargeSampleRow } from './charge.types.js';

const SERIES_MAX_POINTS = 400;

async function loadListCharges(query: ChargeListQuery): Promise<ChargeListResponse> {
  const range = toTimeRange(query);
  const pagination = parsePagination(query);
  const keyword = query.q?.trim() ? query.q.trim() : null;
  const searchPattern = keyword === null ? null : `%${keyword.replace(/[\\%_]/g, '\\$&')}%`;

  const [rows, summaryRow] = await Promise.all([
    chargeRepository.selectChargeRows({
      carId: query.carId,
      from: range.from,
      to: range.to,
      limit: pagination.pageSize,
      offset: pagination.offset,
      searchPattern,
    }),
    chargeRepository.selectChargeSummary(query.carId, range.from, range.to, searchPattern),
  ]);

  const ids = rows.map((row) => row.id);
  const [overrides, appTouMap] = await Promise.all([
    getAppOverrideMap(ids),
    getAppTouCostMap(query.carId, ids),
  ]);
  const total = summaryRow?.total ?? 0;

  return {
    items: rows.map((row) =>
      mapChargeListRow(
        row,
        overrides.get(row.id) ?? null,
        appTouMap.get(row.id)?.amountYuan ?? null,
      ),
    ),
    page: {
      page: pagination.page,
      pageSize: pagination.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pagination.pageSize)),
    },
    summary: {
      count: total,
      totalEnergyAddedKwh: roundTo(summaryRow?.total_energy_added_kwh ?? 0, 2),
      dcCount: summaryRow?.dc_count ?? 0,
      ongoingCount: summaryRow?.ongoing_count ?? 0,
    },
    timezone: DISPLAY_TIMEZONE,
  };
}

function toSampleRows(rows: readonly ChargeSampleRow[]): ChargeSample[] {
  const first = rows[0];
  const firstMs =
    first && first.date_utc
      ? (first.date_utc instanceof Date ? first.date_utc : new Date(first.date_utc)).getTime()
      : 0;

  const samples: ChargeSample[] = [];
  for (const row of rows) {
    const date = row.date_utc instanceof Date ? row.date_utc : new Date(row.date_utc);
    if (Number.isNaN(date.getTime())) continue;
    samples.push({
      tSec: Math.round((date.getTime() - firstMs) / 1000),
      powerKw: row.charger_power,
      batteryLevel: row.battery_level,
      voltageV: row.charger_voltage,
      currentA: row.charger_actual_current,
      phases: row.charger_phases,
      energyAddedKwh: toNumberOrNull(row.charge_energy_added),
      outsideTempC: toNumberOrNull(row.outside_temp),
      batteryHeaterOn: row.battery_heater_on,
    });
  }
  return samples;
}

function downsampleSamples(samples: readonly ChargeSample[]): ChargeSample[] {
  if (samples.length <= SERIES_MAX_POINTS) return [...samples];
  const points = samples.map((sample, index) => ({ x: index, y: sample.powerKw }));
  const indices = lttbIndices(points, SERIES_MAX_POINTS);
  return indices.flatMap((index) => {
    const sample = samples[index];
    return sample ? [sample] : [];
  });
}

async function loadChargeDetail(carId: number, chargeId: number): Promise<ChargeDetail> {
  const row = await chargeRepository.selectChargeById(carId, chargeId);
  if (!row) throw chargeNotFound(chargeId);

  const [sampleRows, costDetail] = await Promise.all([
    chargeRepository.selectChargeSamples(chargeId, MAX_RAW_ROWS),
    getCostDetail(carId, chargeId),
  ]);

  const samples = toSampleRows(sampleRows);
  const added = toNumberOrNull(row.charge_energy_added);
  const used = toNumberOrNull(row.charge_energy_used);
  const startDate = toIsoOrNull(row.start_date_utc) ?? new Date(0).toISOString();
  const isOngoing = row.end_date_utc === null;
  const durationMin =
    row.duration_min ??
    (isOngoing
      ? Math.max(0, Math.floor((Date.now() - new Date(startDate).getTime()) / 60_000))
      : null);

  const hasDc = sampleRows.some((sample) => sample.fast_charger_present === true);
  const chargeType: ChargeType = sampleRows.length === 0 ? 'unknown' : hasDc ? 'dc' : 'ac';
  const peakPowerKw = computeChargingPeakPower(sampleRows.map((sample) => sample.charger_power));

  return {
    id: row.id,
    carId: row.car_id,
    startDate,
    endDate: toIsoOrNull(row.end_date_utc),
    isOngoing,
    chargeType,
    energyAddedKwh: added,
    energyUsedKwh: used,
    durationMin,
    startBatteryLevel: row.start_battery_level,
    endBatteryLevel: row.end_battery_level,
    peakPowerKw,
    avgPowerKw: computeChargingAvgPower({ addedKwh: added, durationMin }),
    lossRatePct: computeChargingLossRate({ addedKwh: added, usedKwh: used }),
    addressLabel: pickAddressLabel({
      name: row.address_name,
      road: row.address_road,
      county: row.address_county,
      city: row.address_city,
      display: row.address_display,
    }),
    cost: {
      amountYuan: costDetail.amountYuan,
      source: costDetail.source,
      reason: costDetail.reason,
    },
    outsideTempAvgC: toNumberOrNull(row.outside_temp_avg),
    startRatedRangeKm: toNumberOrNull(row.start_rated_range_km),
    endRatedRangeKm: toNumberOrNull(row.end_rated_range_km),
    costNote: costDetail.note,
    costUnitPrice: costDetail.unitPrice,
    touBreakdown: costDetail.breakdown,
    sessionFeeYuan: costDetail.sessionFeeYuan,
    samples: downsampleSamples(samples),
    sampleCount: sampleRows.length,
    timezone: DISPLAY_TIMEZONE,
  };
}

export async function listCharges(
  query: ChargeListQuery,
  options: CacheOptions = {},
): Promise<ChargeListResponse> {
  const key = buildCacheKey(
    'charge',
    'list',
    query.carId,
    query.from,
    query.to,
    query.page,
    query.pageSize,
    query.q ?? '-',
  );
  return cached(key, CACHE_TTL_MS.list, options.bypassCache, () => loadListCharges(query));
}

export async function getChargeDetail(
  carId: number,
  chargeId: number,
  options: CacheOptions = {},
): Promise<ChargeDetail> {
  return cached(
    buildCacheKey('charge', 'detail', carId, chargeId),
    CACHE_TTL_MS.detail,
    options.bypassCache,
    () => loadChargeDetail(carId, chargeId),
  );
}

/* ============================ 充电分析（充电站统计 / 直流交流占比 / 时段分布） ============================ */

const CHARGE_ANALYSIS_STATIONS_LIMIT = 10;

function sharePct(part: number, total: number): number | null {
  return total > 0 ? roundTo((part / total) * 100, 1) : null;
}

export async function getChargeAnalysis(
  carId: number,
  query: ChargeAnalysisQuery,
  options: CacheOptions = {},
): Promise<ChargeAnalysisResponse> {
  const range = toTimeRange(query);
  const key = buildCacheKey('charge', 'analysis', carId, query.from, query.to);
  return cached(key, CACHE_TTL_MS.list, options.bypassCache, async () => {
    const [summaryRow, hourlyRows, stationRows] = await Promise.all([
      chargeRepository.selectChargeAnalysisSummary(carId, range.from, range.to),
      chargeRepository.selectChargeAnalysisHourly(carId, range.from, range.to),
      chargeRepository.selectChargeAnalysisStations(
        carId,
        range.from,
        range.to,
        CHARGE_ANALYSIS_STATIONS_LIMIT,
      ),
    ]);

    const chargeCount = summaryRow?.charge_count ?? 0;
    const totalEnergyRaw = summaryRow?.total_energy_kwh ?? 0;
    const dcCount = summaryRow?.dc_count ?? 0;
    const acCount = summaryRow?.ac_count ?? 0;
    const dcEnergyRaw = summaryRow?.dc_energy_kwh ?? 0;
    const acEnergyRaw = summaryRow?.ac_energy_kwh ?? 0;

    const hourlyMap = new Map(hourlyRows.map((row) => [row.hour, row]));
    const hourly: ChargeAnalysisHourBucket[] = [];
    let peakHour: number | null = null;
    let peakCount = 0;
    for (let hour = 0; hour < 24; hour += 1) {
      const row = hourlyMap.get(hour);
      const count = row?.charge_count ?? 0;
      hourly.push({ hour, count, energyKwh: roundTo(row?.energy_kwh ?? 0, 2) });
      if (count > peakCount) {
        peakCount = count;
        peakHour = hour;
      }
    }

    const stations = stationRows.map((row) => ({
      addressId: row.address_id,
      label:
        pickAddressLabel({
          name: row.address_name,
          road: row.address_road,
          county: row.address_county,
          city: row.address_city,
          display: row.address_display,
        }) ?? '未知地点',
      city: row.address_city,
      county: row.address_county,
      chargeCount: row.charge_count,
      energyKwh: roundTo(row.energy_kwh ?? 0, 2),
      lastChargeDate: toIsoOrNull(row.last_charge_utc),
    }));

    return {
      carId,
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      timezone: DISPLAY_TIMEZONE,
      summary: {
        chargeCount,
        totalEnergyKwh: roundTo(totalEnergyRaw, 2),
        totalDurationMin: summaryRow?.total_duration_min ?? 0,
        avgEnergyKwh: chargeCount > 0 ? roundTo(totalEnergyRaw / chargeCount, 2) : null,
        dc: {
          count: dcCount,
          energyKwh: roundTo(dcEnergyRaw, 2),
          countSharePct: sharePct(dcCount, chargeCount),
          energySharePct: sharePct(dcEnergyRaw, totalEnergyRaw),
        },
        ac: {
          count: acCount,
          energyKwh: roundTo(acEnergyRaw, 2),
          countSharePct: sharePct(acCount, chargeCount),
          energySharePct: sharePct(acEnergyRaw, totalEnergyRaw),
        },
        unknownCount: summaryRow?.unknown_count ?? 0,
      },
      stations,
      stationCount: stationRows[0]?.station_total ?? 0,
      hourly,
      peakHour,
    };
  });
}
