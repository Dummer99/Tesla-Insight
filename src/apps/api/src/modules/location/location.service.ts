import {
  DISPLAY_TIMEZONE,
  ERROR_CODES,
  MAX_HEATMAP_CELLS,
  type ChargingPlacesResponse,
  type FrequentPlacesResponse,
  type ChargingGeofenceItem,
  type HeatmapResponse,
  type RegionFootprintResponse,
  type StayPointsResponse,
} from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import { pickAddressLabel } from '../../common/utils/address.js';
import { roundTo, toNumberOrNull } from '../../common/utils/index.js';
import {
  CACHE_TTL_MS,
  buildCacheKey,
  cache,
  cached,
  type CacheOptions,
} from '../../infra/cache/index.js';
import { getCarSummary } from '../car/index.js';
import { createGeofence, listGeofences, updateGeofence } from '../charging-cost/index.js';
import * as locationRepository from './location.repository.js';
import {
  STAY_CLUSTER_RADIUS_M,
  STAY_MIN_VISITS,
  clusterStayPoints,
  type StayAddressInput,
} from './location.stay.js';
import type { StayPointNameBodyInput } from './location.schema.js';

const HISTORY_START = new Date('2000-01-01T00:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;
/** 热力网格边长（度）：0.002° ≈ 222 m（纬度方向），与 location/heatmap.sql 保持一致 */
export const HEATMAP_GRID_DEG = 0.002;
const PLACES_LIMIT = 10;
const REGIONS_LIMIT = 12;
const CHARGING_PLACES_LIMIT = 12;

export async function getHeatmap(
  carId: number,
  fromIso: string | undefined,
  toIso: string | undefined,
  options: CacheOptions = {},
): Promise<HeatmapResponse> {
  const from = fromIso ? new Date(fromIso) : HISTORY_START;
  const to = toIso ? new Date(toIso) : new Date(Date.now() + DAY_MS);
  if (from.getTime() > to.getTime()) {
    throw new AppError(ERROR_CODES.INVALID_RANGE, 'from 不能晚于 to', 400);
  }
  const key = buildCacheKey('location', 'heatmap', carId, fromIso ?? 'all', toIso ?? 'now');
  return cached(key, CACHE_TTL_MS.stats, options.bypassCache, async () => {
    const rows = await locationRepository.selectHeatmapCells(carId, from, to, MAX_HEATMAP_CELLS);
    const cells = rows.map((row) => ({
      latitude: row.latitude,
      longitude: row.longitude,
      samples: row.samples,
      avgSpeedKmh:
        row.avg_speed === null || row.avg_speed === undefined ? null : roundTo(row.avg_speed, 1),
    }));
    return {
      cells,
      cellCount: cells.length,
      totalSamples: cells.reduce((sum, cell) => sum + cell.samples, 0),
      gridDeg: HEATMAP_GRID_DEG,
      from: fromIso ?? null,
      to: toIso ?? null,
      timezone: DISPLAY_TIMEZONE,
    };
  });
}

export async function getFrequentPlaces(
  carId: number,
  options: CacheOptions = {},
): Promise<FrequentPlacesResponse> {
  const key = buildCacheKey('location', 'places', carId);
  return cached(key, CACHE_TTL_MS.settings, options.bypassCache, async () => {
    const rows = await locationRepository.selectFrequentPlaces(carId, PLACES_LIMIT);
    const items = rows.map((row) => ({
      addressId: row.address_id,
      label:
        pickAddressLabel({
          name: row.name,
          road: row.road,
          county: row.county,
          city: row.city,
          display: row.display_name,
        }) ?? `地址 #${row.address_id}`,
      visits: row.visits,
      totalKm: roundTo(row.total_km, 1),
      latitude: toNumberOrNull(row.latitude),
      longitude: toNumberOrNull(row.longitude),
      city: row.city,
      county: row.county,
    }));
    return { items, totalVisits: items.reduce((sum, item) => sum + item.visits, 0) };
  });
}

export async function getRegions(
  carId: number,
  options: CacheOptions = {},
): Promise<RegionFootprintResponse> {
  const key = buildCacheKey('location', 'regions', carId);
  return cached(key, CACHE_TTL_MS.settings, options.bypassCache, async () => {
    const rows = await locationRepository.selectRegions(carId, REGIONS_LIMIT);
    const items = rows.map((row) => ({
      region: row.region,
      city: row.city,
      trips: row.trips,
      km: roundTo(row.km, 1),
    }));
    return { items, totalTrips: items.reduce((sum, item) => sum + item.trips, 0) };
  });
}

export async function getChargingPlaces(
  carId: number,
  options: CacheOptions = {},
): Promise<ChargingPlacesResponse> {
  const key = buildCacheKey('location', 'charging-places', carId);
  return cached(key, CACHE_TTL_MS.settings, options.bypassCache, async () => {
    const rows = await locationRepository.selectChargingPlaces(carId, CHARGING_PLACES_LIMIT);
    return {
      items: rows.map((row) => ({
        label: row.location,
        sessions: row.sessions,
        energyKwh: roundTo(row.energy_kwh, 2),
        latitude: toNumberOrNull(row.latitude),
        longitude: toNumberOrNull(row.longitude),
      })),
    };
  });
}

/* ============================ 停留点聚类 / 地址命名（ADR-0011） ============================ */

const STAY_ADDRESS_LIMIT = 500;

export async function getStayPoints(
  carId: number,
  options: CacheOptions = {},
): Promise<StayPointsResponse> {
  const key = buildCacheKey('location', 'stay-points', carId);
  return cached(key, CACHE_TTL_MS.settings, options.bypassCache, async () => {
    const [rows, geofences] = await Promise.all([
      locationRepository.selectStayAddresses(carId, STAY_ADDRESS_LIMIT),
      listGeofences(),
    ]);
    const addresses: StayAddressInput[] = rows.map((row) => ({
      addressId: row.address_id,
      visits: row.visits,
      dwellSec: row.dwell_sec,
      label:
        pickAddressLabel({
          name: row.name,
          road: row.road,
          county: row.county,
          city: row.city,
          display: row.display_name,
        }) ?? `地址 #${row.address_id}`,
      latitude: row.latitude,
      longitude: row.longitude,
      city: row.city,
      county: row.county,
    }));
    const clusters = clusterStayPoints(
      addresses,
      geofences.items.map((geofence) => ({
        id: geofence.id,
        name: geofence.name,
        latitude: geofence.latitude,
        longitude: geofence.longitude,
        radiusM: geofence.radiusM,
      })),
    );
    const items = clusters.map((cluster) => ({
      id: cluster.id,
      label: cluster.label,
      name: cluster.name,
      latitude: cluster.latitude,
      longitude: cluster.longitude,
      radiusM: cluster.radiusM,
      visits: cluster.visits,
      dwellMin: Math.round(cluster.dwellSec / 60),
      addressIds: cluster.addressIds,
      addressCount: cluster.addressCount,
      city: cluster.city,
      county: cluster.county,
      geofenceId: cluster.geofenceId,
      geofenceName: cluster.geofenceName,
      isNamed: cluster.isNamed,
    }));
    return {
      items,
      clusterCount: items.length,
      totalVisits: items.reduce((sum, item) => sum + item.visits, 0),
      totalDwellMin: items.reduce((sum, item) => sum + item.dwellMin, 0),
      clusterRadiusM: STAY_CLUSTER_RADIUS_M,
      minVisits: STAY_MIN_VISITS,
      timezone: DISPLAY_TIMEZONE,
    };
  });
}

/** 为停留点命名：复用 app.charging_geofences（新建或重命名已有围栏），不写 public 表 */
export async function nameStayPoint(body: StayPointNameBodyInput): Promise<ChargingGeofenceItem> {
  await getCarSummary(body.carId);
  const name = body.name.trim();
  if (body.geofenceId !== undefined && body.geofenceId !== null) {
    const geofences = await listGeofences();
    const existing = geofences.items.find((geofence) => geofence.id === body.geofenceId);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, '围栏不存在', 404, { geofenceId: body.geofenceId });
    }
    const updated = await updateGeofence(existing.id, {
      name,
      latitude: existing.latitude,
      longitude: existing.longitude,
      radiusM: existing.radiusM,
      costPerUnit: existing.costPerUnit,
      sessionFee: existing.sessionFee,
    });
    cache.invalidatePrefix('insight:location:');
    return updated;
  }
  const created = await createGeofence({
    name,
    latitude: roundTo(body.latitude, 6),
    longitude: roundTo(body.longitude, 6),
    radiusM: body.radiusM ?? 200,
    costPerUnit: null,
    sessionFee: null,
  });
  cache.invalidatePrefix('insight:location:');
  return created;
}
