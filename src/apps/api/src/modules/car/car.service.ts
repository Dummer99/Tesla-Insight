import type { CarListResponse, CarStatusResponse, CarSummary } from '@tesla-insight/shared';
import { toIsoUtc } from '../../common/utils/index.js';
import { CACHE_TTL_MS, buildCacheKey, cached, type CacheOptions } from '../../infra/cache/index.js';

import { createTeslaMateApiClient } from '../../infra/teslamate-api/index.js';
import { carNotFound } from './car.errors.js';
import { mapCarRow, mapLatestPosition } from './car.mapper.js';
import * as carRepository from './car.repository.js';
import type { CarBasics, LatestPositionRow } from './car.types.js';

/** 全量历史统计窗口（数据起点 2026-12-17；向前留足空间，向后覆盖时钟偏差） */
const HISTORY_START = new Date('2000-01-01T00:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function historyEnd(now: Date = new Date()): Date {
  return new Date(now.getTime() + DAY_MS);
}

function latestPositionWindow(now: Date = new Date()): { from: Date; to: Date } {
  return { from: new Date(now.getTime() - 90 * DAY_MS), to: new Date(now.getTime() + DAY_MS) };
}

async function buildSummary(
  row: Awaited<ReturnType<typeof carRepository.selectCars>>[number],
): Promise<CarSummary> {
  const to = historyEnd();
  const [stats, latest] = await Promise.all([
    carRepository.selectCarStats(row.id, HISTORY_START, to),
    carRepository.selectLatestPosition(row.id, HISTORY_START, to),
  ]);
  const summary = mapCarRow(row, stats);
  return { ...summary, odometerKm: latest?.odometer ?? null };
}

async function loadListCars(): Promise<CarListResponse> {
  const rows = await carRepository.selectCars();
  const items = await Promise.all(rows.map((row) => buildSummary(row)));
  return { items };
}

export async function getCarSummary(carId: number): Promise<CarSummary> {
  const rows = await carRepository.selectCars();
  const row = rows.find((item) => item.id === carId);
  if (!row) throw carNotFound(carId);
  return buildSummary(row);
}

/** 供其他模块（drive）读取车辆容量配置 */
export async function getCarBasics(carId: number): Promise<CarBasics> {
  const row = await carRepository.selectCarBasics(carId);
  if (!row) throw carNotFound(carId);
  const usable = row.usable_kwh_new;
  return { id: row.id, usableKwhNew: usable === null ? null : Number(usable) };
}

async function fetchLatestPosition(
  carId: number,
  from: Date,
  to: Date,
): Promise<LatestPositionRow | null> {
  return carRepository.selectLatestPosition(carId, from, to);
}

async function loadCarStatus(carId: number): Promise<CarStatusResponse> {
  const [car, updateRow] = await Promise.all([
    getCarSummary(carId),
    carRepository.selectLatestUpdate(carId),
  ]);

  const now = new Date();
  const window = latestPositionWindow(now);
  const latestRow = await fetchLatestPosition(carId, window.from, window.to);

  let upstream: Record<string, unknown> | null;
  let upstreamAvailable: boolean;
  try {
    const client = createTeslaMateApiClient();
    upstream = await client.getVehicleStatus(carId);
    upstreamAvailable = true;
  } catch {
    // 上游不可用不阻断页面：降级为最后已知状态（stale=true），由前端展示“数据延迟”标记
    upstream = null;
    upstreamAvailable = false;
  }

  return {
    carId,
    fetchedAt: toIsoUtc(now),
    upstreamAvailable,
    stale: !upstreamAvailable,
    upstream,
    latestPosition: latestRow ? mapLatestPosition(latestRow) : null,
    latestUpdateVersion: updateRow?.version ?? null,
    car,
  };
}

export async function listCars(options: CacheOptions = {}): Promise<CarListResponse> {
  return cached(
    buildCacheKey('car', 'list', 1),
    CACHE_TTL_MS.list,
    options.bypassCache,
    loadListCars,
  );
}

export async function getCarStatus(
  carId: number,
  options: CacheOptions = {},
): Promise<CarStatusResponse> {
  return cached(
    buildCacheKey('status', 'car', carId),
    CACHE_TTL_MS.vehicleStatus,
    options.bypassCache,
    () => loadCarStatus(carId),
  );
}
