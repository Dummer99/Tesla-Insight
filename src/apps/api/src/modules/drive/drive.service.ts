import {
  DISPLAY_TIMEZONE,
  MAX_TRACK_POINTS,
  type DriveAnnotationRemovalResponse,
  type DriveAnnotationResponse,
  type DriveCompareItem,
  type DriveCompareResponse,
  type DriveDetail,
  type DriveDriving,
  type DriveListResponse,
  type DriveSeriesPoint,
  type DriveSimilarResponse,
  type DriveTagListResponse,
  type DriveTrackPoint,
} from '@tesla-insight/shared';
import { parsePagination, parseSort, toTimeRange } from '../../common/http/index.js';
import { roundTo, toIsoOrNull } from '../../common/utils/index.js';
import {
  CACHE_TTL_MS,
  buildCacheKey,
  cache,
  cached,
  type CacheOptions,
} from '../../infra/cache/index.js';
import { logger } from '../../infra/logger/index.js';
import { getCarBasics } from '../car/index.js';
import {
  computeDrivingScore,
  computeEnergyClimateShare,
  computeEnergyConsumption,
  computeEnergyDisplay,
  computeEnergyRegenRatio,
  computeEnergyTripKwh,
  computeIdleRatio,
  computeOverspeedRatio,
  integratePower,
  type PowerSample,
} from '../metric/index.js';
import { downsampleTrack, lttbIndices } from './drive.downsample.js';
import { driveNotFound, invalidCompareIds } from './drive.errors.js';
import { mapDriveRow, mapOptionalNumber, type DriveAnnotationEntry } from './drive.mapper.js';
import * as driveRepository from './drive.repository.js';
import type { DriveListQuery, DriveRow } from './drive.types.js';

const SERIES_MAX_POINTS = 400;
/** 单次从库中取回的定位点数上限（列式聚合返回单行）；超出等步长抽稀，指标标记为估算 */
const DRIVE_POSITION_FETCH_LIMIT = 1400;
const SORT_FIELDS = new Set(['distance', 'durationMin', 'speedMax']);

async function loadListDrives(query: DriveListQuery): Promise<DriveListResponse> {
  const range = toTimeRange(query);
  const pagination = parsePagination(query);
  const sort = parseSort(query.sort);
  const sortField =
    sort && SORT_FIELDS.has(sort.field)
      ? (sort.field as 'distance' | 'durationMin' | 'speedMax')
      : null;
  const maxDistanceKm = query.maxDistanceKm ?? null;
  const tag = query.tag?.trim() ? query.tag.trim() : null;
  const keyword = query.q?.trim() ? query.q.trim() : null;
  const searchPattern = keyword === null ? null : `%${keyword.replace(/[\\%_]/g, '\\$&')}%`;

  // 标签筛选：先由 app.drive_annotations 解析命中的 drive_id，再下推到只读 SQL（空数组 = 无匹配）
  let tagDriveIds: number[] | null = null;
  if (tag !== null) {
    const tagged = await driveRepository.selectDriveIdsByTag(tag);
    tagDriveIds = tagged.map((row) => row.driveId);
  }

  const [rows, countRow] = await Promise.all([
    driveRepository.selectDriveRows({
      carId: query.carId,
      from: range.from,
      to: range.to,
      limit: pagination.pageSize,
      offset: pagination.offset,
      sortField,
      sortDirection: sort?.direction ?? 'desc',
      maxDistanceKm,
      tagDriveIds,
      searchPattern,
    }),
    driveRepository.selectDriveCount(
      query.carId,
      range.from,
      range.to,
      maxDistanceKm,
      tagDriveIds,
      searchPattern,
    ),
  ]);

  const ids = rows.map((row) => row.id);
  const [energyRows, annotationRows] = await Promise.all([
    driveRepository.selectDriveEnergy(ids, query.carId, range.from, range.to),
    driveRepository.selectAnnotations(ids),
  ]);
  const energyByDrive = new Map(energyRows.map((row) => [row.drive_id, row.energy_kwh]));
  const annotationByDrive = buildAnnotationMap(annotationRows);

  const total = countRow?.total ?? 0;
  return {
    items: rows.map((row) =>
      mapDriveRow(row, energyByDrive.get(row.id) ?? null, annotationByDrive.get(row.id) ?? null),
    ),
    page: {
      page: pagination.page,
      pageSize: pagination.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pagination.pageSize)),
    },
    summary: {
      count: total,
      totalKm: roundTo(countRow?.total_km ?? 0, 1),
      totalMinutes: countRow?.total_minutes ?? 0,
    },
    timezone: DISPLAY_TIMEZONE,
  };
}

function buildAnnotationMap(
  rows: ReadonlyArray<{ driveId: number; tags: string[]; note: string | null }>,
): Map<number, DriveAnnotationEntry> {
  const map = new Map<number, DriveAnnotationEntry>();
  for (const row of rows) map.set(row.driveId, { tags: row.tags, note: row.note });
  return map;
}

interface PositionSample {
  timeSec: number;
  latitude: number;
  longitude: number;
  speedKmh: number | null;
  powerKw: number | null;
  batteryLevel: number | null;
  usableBatteryLevel: number | null;
  elevationM: number | null;
  isClimateOn: boolean | null;
  batteryHeaterOn: boolean | null;
}

function toPositionSamples(
  row: Awaited<ReturnType<typeof driveRepository.selectDrivePositions>>,
): PositionSample[] {
  if (!row || !row.t_sec) return [];
  const samples: PositionSample[] = [];
  const times = row.t_sec;
  for (let index = 0; index < times.length; index += 1) {
    const timeSec = times[index];
    const latitude = row.latitude?.[index];
    const longitude = row.longitude?.[index];
    if (timeSec === undefined || latitude === undefined || longitude === undefined) continue;
    samples.push({
      timeSec: Math.round(timeSec),
      latitude,
      longitude,
      speedKmh: row.speed?.[index] ?? null,
      powerKw: row.power?.[index] ?? null,
      batteryLevel: row.battery_level?.[index] ?? null,
      usableBatteryLevel: row.usable_battery_level?.[index] ?? null,
      elevationM: row.elevation?.[index] ?? null,
      isClimateOn: row.is_climate_on?.[index] ?? null,
      batteryHeaterOn: row.battery_heater_on?.[index] ?? null,
    });
  }
  return samples;
}

function buildSeries(samples: readonly PositionSample[]): DriveSeriesPoint[] {
  if (samples.length === 0) return [];
  const first = samples[0]?.timeSec ?? 0;
  const points = samples.map((sample, index) => ({
    x: index,
    y: sample.speedKmh ?? 0,
  }));
  const indices = lttbIndices(points, Math.min(SERIES_MAX_POINTS, samples.length));
  return indices.flatMap((index) => {
    const sample = samples[index];
    if (!sample) return [];
    return [
      {
        tSec: sample.timeSec - first,
        speedKmh: sample.speedKmh,
        powerKw: sample.powerKw,
        batteryLevel: sample.batteryLevel,
        elevationM: sample.elevationM,
      },
    ];
  });
}

function buildTrack(samples: readonly PositionSample[]): DriveTrackPoint[] {
  const raw = samples.map((sample) => ({
    timeSec: sample.timeSec,
    latitude: sample.latitude,
    longitude: sample.longitude,
    speedKmh: sample.speedKmh,
    powerKw: sample.powerKw,
    elevationM: sample.elevationM,
  }));
  const originSec = samples[0]?.timeSec ?? 0;
  return downsampleTrack(raw, MAX_TRACK_POINTS).map((point) => ({
    tSec: Math.round(point.timeSec - originSec),
    latitude: point.latitude,
    longitude: point.longitude,
    speedKmh: point.speedKmh,
    powerKw: point.powerKw,
    elevationM: point.elevationM,
  }));
}

function firstNonNull<T>(values: readonly (T | null)[]): T | null {
  for (const value of values) if (value !== null) return value;
  return null;
}

function lastNonNull<T>(values: readonly (T | null)[]): T | null {
  for (let index = values.length - 1; index >= 0; index -= 1) {
    const value = values[index];
    if (value !== undefined && value !== null) return value;
  }
  return null;
}

async function loadDriveDetail(carId: number, driveId: number): Promise<DriveDetail> {
  const row: DriveRow | null = await driveRepository.selectDriveById(carId, driveId);
  if (!row) throw driveNotFound(driveId);

  const start = new Date(toIsoOrNull(row.start_date_utc) ?? Date.now());
  const end = new Date(toIsoOrNull(row.end_date_utc) ?? Date.now());
  const safeEnd = end.getTime() > start.getTime() ? end : new Date(start.getTime() + 60_000);

  const [annotation, signatureRow, carBasics] = await Promise.all([
    driveRepository.selectAnnotation(driveId),
    driveRepository.selectTrackSignature(carId, driveId),
    getCarBasics(carId),
  ]);
  // 轨迹预计算命中：定位签名一致（点数/最大 id/最后时间/可用容量）时直接返回快照，免拉取明细
  const signature = `${signatureRow.position_count}:${signatureRow.max_position_id}:${toIsoOrNull(signatureRow.last_position_utc) ?? '-'}:${carBasics.usableKwhNew ?? '-'}:${row.distance ?? '-'}:${row.duration_min ?? '-'}:${toIsoOrNull(row.end_date_utc) ?? '-'}`;
  const trackCache = await driveRepository.selectDriveTrackCache(driveId);
  if (trackCache && trackCache.carId === carId && trackCache.signature === signature) {
    const payload = trackCache.payload as unknown as Partial<DriveDetail>;
    if (
      payload.id === driveId &&
      Array.isArray(payload.track) &&
      Array.isArray(payload.series) &&
      payload.metrics &&
      payload.energyBreakdown !== undefined
    ) {
      return {
        ...(payload as DriveDetail),
        tags: annotation?.tags ?? [],
        note: annotation?.note ?? null,
      };
    }
  }

  const [positionsRow, drivingSummary, drivingEventRows] = await Promise.all([
    driveRepository.selectDrivePositions(
      carId,
      driveId,
      start,
      safeEnd,
      DRIVE_POSITION_FETCH_LIMIT,
    ),
    driveRepository.selectDrivingSummary(carId, driveId, start, safeEnd),
    driveRepository.selectDrivingEvents(
      carId,
      driveId,
      start,
      safeEnd,
      Math.floor(start.getTime() / 1000),
    ),
  ]);

  const samples = toPositionSamples(positionsRow);
  const totalCount = positionsRow?.total_rows ?? samples.length;
  const sampled = totalCount > (positionsRow?.picked_rows ?? samples.length);
  const distanceKm = row.distance;

  const powerSamples: PowerSample[] = samples.map((sample) => ({
    timeSec: sample.timeSec,
    powerKw: sample.powerKw,
    isClimateOn: sample.isClimateOn,
    speedKmh: sample.speedKmh,
    batteryHeaterOn: sample.batteryHeaterOn,
  }));
  const integration = integratePower(powerSamples);

  const usableStartPct = firstNonNull(samples.map((sample) => sample.usableBatteryLevel));
  const usableEndPct = lastNonNull(samples.map((sample) => sample.usableBatteryLevel));

  const tripKwhBySoc = computeEnergyTripKwh({
    startUsablePct: usableStartPct,
    endUsablePct: usableEndPct,
    usableKwh: carBasics.usableKwhNew,
  });
  const netKwh = integration.intervalCount > 0 ? integration.netKwhSigned : null;

  let tripKwhValue = tripKwhBySoc;
  let tripKwhEstimated = false;
  if (tripKwhValue === null && netKwh !== null && netKwh > 0) {
    tripKwhValue = roundTo(netKwh, 2);
    tripKwhEstimated = true;
  } else if (tripKwhValue !== null && sampled) {
    tripKwhEstimated = true;
  }

  const energyKwh = tripKwhValue ?? (netKwh !== null && netKwh > 0 ? roundTo(netKwh, 2) : null);
  const baseItem = mapDriveRow(row, energyKwh, annotation);

  const overspeedRatioPct = computeOverspeedRatio(
    drivingSummary.overspeed_sec,
    drivingSummary.moving_sec,
  );
  const idleRatioPct = computeIdleRatio(drivingSummary.idle_sec, drivingSummary.moving_sec);
  const driving: DriveDriving = {
    metricId: 'driving.score',
    score:
      drivingSummary.moving_sec > 0
        ? computeDrivingScore({
            hardAccelCount: drivingSummary.hard_accel_count,
            hardBrakeCount: drivingSummary.hard_brake_count,
            overspeedRatioPct,
            idleRatioPct,
          })
        : null,
    hardAccelCount: drivingSummary.hard_accel_count,
    hardBrakeCount: drivingSummary.hard_brake_count,
    overspeedRatioPct,
    idleRatioPct,
    overspeedSec: roundTo(drivingSummary.overspeed_sec, 1),
    idleSec: roundTo(drivingSummary.idle_sec, 1),
    movingSec: roundTo(drivingSummary.moving_sec, 1),
    events: drivingEventRows.map((event) => ({
      kind: event.kind,
      tSec: Math.round(event.t_sec),
      latitude: event.latitude,
      longitude: event.longitude,
      speedKmh: event.speed_kmh,
      accelG: roundTo(event.accel_g, 2),
    })),
  };

  const climateFlags = samples.map((sample) => sample.isClimateOn);
  const anyClimateOn = climateFlags.some((flag) => flag === true);
  const anyClimateKnown = climateFlags.some((flag) => flag !== null);
  const climateUsed = anyClimateOn ? true : anyClimateKnown ? false : null;

  const detail: DriveDetail = {
    ...baseItem,
    startBatteryLevel: firstNonNull(samples.map((sample) => sample.batteryLevel)),
    endBatteryLevel: lastNonNull(samples.map((sample) => sample.batteryLevel)),
    usableBatteryStartPct: usableStartPct,
    usableBatteryEndPct: usableEndPct,
    outsideTempAvgC: mapOptionalNumber(row.outside_temp_avg),
    insideTempAvgC: mapOptionalNumber(row.inside_temp_avg),
    climateUsed,
    startRatedRangeKm: mapOptionalNumber(row.start_rated_range_km),
    endRatedRangeKm: mapOptionalNumber(row.end_rated_range_km),
    series: buildSeries(samples),
    track: buildTrack(samples),
    trackPointCount: totalCount,
    sampled,
    metrics: {
      metricId: 'energy.display',
      consumptionWhKm: computeEnergyConsumption({
        totalKwh: energyKwh ?? 0,
        totalKm: distanceKm ?? 0,
      }),
      tripKwh: {
        metricId: 'energy.trip_kwh',
        value: tripKwhValue,
        estimated: tripKwhEstimated,
      },
      displayWhKm: computeEnergyDisplay(integration, distanceKm),
      regenRatioPct: computeEnergyRegenRatio(integration),
      climateSharePct: computeEnergyClimateShare(integration),
    },
    driving,
    energyBreakdown:
      integration.intervalCount > 0
        ? {
            dischargeKwh: roundTo(integration.dischargeKwh, 2),
            drivingKwh: roundTo(integration.drivingKwh, 2),
            parkingClimateKwh: roundTo(integration.parkingClimateKwh, 2),
            heaterKwh: roundTo(integration.heaterKwh, 2),
            otherParkingKwh: roundTo(integration.otherParkingKwh, 2),
            regenKwh: roundTo(integration.regenKwh, 2),
          }
        : null,
    timezone: DISPLAY_TIMEZONE,
  };

  try {
    const cacheable = { ...detail } as unknown as Record<string, unknown>;
    delete cacheable.tags;
    delete cacheable.note;
    await driveRepository.saveDriveTrackCache(driveId, carId, signature, cacheable);
  } catch (error) {
    logger.warn({ err: error, driveId }, 'save drive track cache failed');
  }
  return detail;
}

export async function listDrives(
  query: DriveListQuery,
  options: CacheOptions = {},
): Promise<DriveListResponse> {
  const key = buildCacheKey(
    'drive',
    'list',
    query.carId,
    query.from,
    query.to,
    query.page,
    query.pageSize,
    query.sort ?? 'startDate:desc',
    query.maxDistanceKm ?? '-',
    query.tag ?? '-',
    query.q ?? '-',
  );
  return cached(key, CACHE_TTL_MS.list, options.bypassCache, () => loadListDrives(query));
}

export async function getDriveDetail(
  carId: number,
  driveId: number,
  options: CacheOptions = {},
): Promise<DriveDetail> {
  return cached(
    buildCacheKey('drive', 'detail', carId, driveId),
    CACHE_TTL_MS.detail,
    options.bypassCache,
    () => loadDriveDetail(carId, driveId),
  );
}

/* ============================ 行程标注（app.drive_annotations，ADR-0009） ============================ */

const MAX_DRIVE_TAGS = 8;

function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim();
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    result.push(tag);
    if (result.length >= MAX_DRIVE_TAGS) break;
  }
  return result;
}

export async function saveDriveAnnotation(
  carId: number,
  driveId: number,
  body: { tags: readonly string[]; note?: string | null | undefined },
): Promise<DriveAnnotationResponse> {
  const drive = await driveRepository.selectDriveById(carId, driveId);
  if (!drive) throw driveNotFound(driveId);

  const tags = normalizeTags(body.tags);
  const trimmedNote = body.note?.trim() ?? '';
  const note = trimmedNote === '' ? null : trimmedNote;
  const saved = await driveRepository.upsertAnnotation(driveId, { tags, note });
  invalidateDriveCaches();
  return {
    driveId: saved.driveId,
    tags: saved.tags,
    note: saved.note,
    updatedAt: toIsoOrNull(saved.updatedAt) ?? new Date(0).toISOString(),
  };
}

export async function removeDriveAnnotation(
  carId: number,
  driveId: number,
): Promise<DriveAnnotationRemovalResponse> {
  const drive = await driveRepository.selectDriveById(carId, driveId);
  if (!drive) throw driveNotFound(driveId);
  const removed = await driveRepository.deleteAnnotation(driveId);
  invalidateDriveCaches();
  return { driveId, removed: removed > 0 };
}

export async function getDriveTags(
  carId: number,
  options: CacheOptions = {},
): Promise<DriveTagListResponse> {
  return cached(
    buildCacheKey('drive', 'tags', carId),
    CACHE_TTL_MS.settings,
    options.bypassCache,
    async () => {
      const rows = await driveRepository.listAnnotations();
      const counts = new Map<string, number>();
      for (const row of rows) {
        for (const tag of row.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
      return {
        items: [...counts.entries()]
          .map(([tag, count]) => ({ tag, count }))
          .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)),
      };
    },
  );
}

/* ============================ 同路线历史 / 多行程对比 ============================ */

function rangeFromRows(rows: readonly DriveRow[]): { from: Date; to: Date } {
  const startTimes: number[] = [];
  const endTimes: number[] = [];
  for (const row of rows) {
    const startIso = toIsoOrNull(row.start_date_utc);
    if (!startIso) continue;
    const startMs = new Date(startIso).getTime();
    const endIso = toIsoOrNull(row.end_date_utc);
    const endMs = endIso ? new Date(endIso).getTime() : startMs;
    if (Number.isFinite(startMs)) startTimes.push(startMs);
    if (Number.isFinite(endMs)) endTimes.push(Math.max(endMs, startMs));
  }
  const from = new Date(
    (startTimes.length > 0 ? Math.min(...startTimes) : Date.now()) - 10 * 60_000,
  );
  const to = new Date((endTimes.length > 0 ? Math.max(...endTimes) : Date.now()) + 6 * 60 * 60_000);
  return { from, to };
}

export async function getDriveSimilarDrives(
  carId: number,
  driveId: number,
  limit: number,
  options: CacheOptions = {},
): Promise<DriveSimilarResponse> {
  return cached(
    buildCacheKey('drive', 'similar', carId, driveId, limit),
    CACHE_TTL_MS.detail,
    options.bypassCache,
    async () => {
      const source = await driveRepository.selectDriveById(carId, driveId);
      if (!source) throw driveNotFound(driveId);
      const rows = await driveRepository.selectSimilarDrives(carId, driveId, limit);
      if (rows.length === 0) return { sourceDriveId: driveId, items: [], total: 0 };

      const ids = rows.map((row) => row.id);
      const { from, to } = rangeFromRows(rows);
      const [energyRows, annotationRows] = await Promise.all([
        driveRepository.selectDriveEnergy(ids, carId, from, to),
        driveRepository.selectAnnotations(ids),
      ]);
      const energyByDrive = new Map(energyRows.map((row) => [row.drive_id, row.energy_kwh]));
      const annotationByDrive = buildAnnotationMap(annotationRows);

      return {
        sourceDriveId: driveId,
        items: rows.map((row) => ({
          ...mapDriveRow(
            row,
            energyByDrive.get(row.id) ?? null,
            annotationByDrive.get(row.id) ?? null,
          ),
          sameRoute: row.same_route,
        })),
        total: rows.length,
      };
    },
  );
}

export async function compareDrives(
  carId: number,
  ids: readonly number[],
  options: CacheOptions = {},
): Promise<DriveCompareResponse> {
  const unique = [...new Set(ids)];
  if (
    unique.length < 2 ||
    unique.length > 5 ||
    unique.some((id) => !Number.isInteger(id) || id <= 0)
  ) {
    throw invalidCompareIds();
  }
  return cached(
    buildCacheKey('drive', 'compare', carId, ...unique),
    CACHE_TTL_MS.detail,
    options.bypassCache,
    async () => {
      const rows = await driveRepository.selectDrivesByIds(carId, unique);
      if (rows.length === 0) return { items: [] };

      const { from, to } = rangeFromRows(rows);
      const energyRows = await driveRepository.selectDriveEnergy(
        rows.map((row) => row.id),
        carId,
        from,
        to,
      );
      const energyByDrive = new Map(energyRows.map((row) => [row.drive_id, row.energy_kwh]));
      const rowById = new Map(rows.map((row) => [row.id, row]));

      const items: DriveCompareItem[] = [];
      for (const id of unique) {
        const row = rowById.get(id);
        if (!row) continue;
        const base = mapDriveRow(row, energyByDrive.get(id) ?? null);
        const avgSpeedKmh =
          base.distanceKm !== null && base.durationMin !== null && base.durationMin > 0
            ? roundTo(base.distanceKm / (base.durationMin / 60), 1)
            : null;
        items.push({
          id: base.id,
          startDate: base.startDate,
          endDate: base.endDate,
          startAddress: base.startAddress,
          endAddress: base.endAddress,
          distanceKm: base.distanceKm,
          durationMin: base.durationMin,
          avgSpeedKmh,
          speedMaxKmh: base.speedMaxKmh,
          energyKwh: base.energyKwh,
          consumptionWhKm: base.consumptionWhKm,
          ascentM: base.ascentM,
          descentM: base.descentM,
        });
      }
      return { items };
    },
  );
}

/** 行程标注写入后：失效列表/详情/标签/同路线/对比与总览缓存 */
function invalidateDriveCaches(): void {
  cache.invalidatePrefix('insight:drive:');
  cache.invalidatePrefix('insight:overview:');
}
