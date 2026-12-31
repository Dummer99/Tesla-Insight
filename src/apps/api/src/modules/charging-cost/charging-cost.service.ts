import {
  MAX_RAW_ROWS,
  type ChargeCostInfo,
  type ChargingCostStatus,
  type ChargingGeofenceItem,
  type ChargingGeofenceListResponse,
  type ChargingSettingsResponse,
  type CostOverrideResponse,
  type TouRateItem,
  type TouRateListResponse,
} from '@tesla-insight/shared';
import { roundTo, toIsoOrNull, toNumberOrNull } from '../../common/utils/index.js';
import {
  CACHE_TTL_MS,
  buildCacheKey,
  cache,
  cached,
  type CacheOptions,
} from '../../infra/cache/index.js';
import {
  chargeNotFound,
  geofenceMissing,
  geofenceNotFound,
  rateOverlap,
  touRateNotFound,
} from './charging-cost.errors.js';
import * as chargingCostRepository from './charging-cost.repository.js';
import {
  computeTouCostForBuckets,
  intervalsOverlap,
  type TouCostResult,
  type TouEnergyBucket,
  type TouGeofenceConfig,
  type TouGeoPoint,
  type TouPricingConfig,
  type TouRateRule,
} from './charging-cost.tou.js';
import type {
  ChargingSettingsBody,
  CostDetail,
  CostOverrideBody,
  CostSourcesInput,
  GeofenceBody,
  TouRateBody,
} from './charging-cost.types.js';

/**
 * 费用口径（指标 charging.tou_cost 边界条件，规范 §5.2 / 红线 15）：
 * 覆盖表优先，未配置任何来源时返回 RATE_NOT_CONFIGURED，禁止展示 0 元。
 * 优先级：app 手工覆盖 > TeslaMate 公开覆盖 > 应用 TOU 计算 > TeslaMate TOU 结果 > TeslaMate 原生 cost。
 */
export function resolveCostInfo(input: CostSourcesInput): ChargeCostInfo {
  if (input.appOverrideCost !== null) {
    return { amountYuan: roundTo(input.appOverrideCost, 2), source: 'override', reason: null };
  }
  if (input.teslamateOverrideCost !== null) {
    return {
      amountYuan: roundTo(input.teslamateOverrideCost, 2),
      source: 'teslamate_override',
      reason: null,
    };
  }
  if (input.appTouCost !== undefined && input.appTouCost !== null) {
    return { amountYuan: roundTo(input.appTouCost, 2), source: 'app_tou', reason: null };
  }
  if (input.touCost !== null) {
    return { amountYuan: roundTo(input.touCost, 2), source: 'tou', reason: null };
  }
  if (input.baseCost !== null) {
    return { amountYuan: roundTo(input.baseCost, 2), source: 'teslamate', reason: null };
  }
  return { amountYuan: null, source: null, reason: 'RATE_NOT_CONFIGURED' };
}

export interface AppOverrideMapEntry {
  totalCost: number;
  unitPrice: number | null;
  note: string | null;
}

/** 批量读取 app 手工覆盖（供 charge 列表一次解析整页费用） */
export async function getAppOverrideMap(
  chargingProcessIds: readonly number[],
): Promise<Map<number, AppOverrideMapEntry>> {
  const rows = await chargingCostRepository.selectAppOverrides(chargingProcessIds);
  const map = new Map<number, AppOverrideMapEntry>();
  for (const row of rows) {
    map.set(row.chargingProcessId, {
      totalCost: Number(row.totalCost),
      unitPrice: row.unitPrice === null ? null : Number(row.unitPrice),
      note: row.note,
    });
  }
  return map;
}

/* ============================ 应用电价配置加载（缓存 10 分钟，写入即失效） ============================ */

async function loadPricingConfigUncached(): Promise<TouPricingConfig> {
  const [geofences, rules, settings] = await Promise.all([
    chargingCostRepository.listPricingGeofences(),
    chargingCostRepository.listPricingRules(),
    chargingCostRepository.getChargingSettings(),
  ]);
  return {
    geofences: geofences.map((row): TouGeofenceConfig => ({
      id: row.id,
      name: row.name,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      radiusM: row.radiusM,
      costPerUnit: row.costPerUnit === null ? null : Number(row.costPerUnit),
      sessionFee: row.sessionFee === null ? null : Number(row.sessionFee),
    })),
    rules: rules.map((row): TouRateRule => ({
      id: row.id,
      geofenceId: row.geofenceId,
      hourStart: row.hourStart,
      hourEnd: row.hourEnd,
      rate: Number(row.rate),
      weekdayMask: row.weekdayMask,
      applyToDc: row.applyToDc,
      label: row.label,
    })),
    defaultRate: settings?.defaultRate == null ? null : Number(settings.defaultRate),
  };
}

async function loadPricingConfig(): Promise<TouPricingConfig> {
  return cached(
    buildCacheKey('charging-cost', 'config', 1),
    CACHE_TTL_MS.settings,
    false,
    loadPricingConfigUncached,
  );
}

function hasAnyPriceSource(config: TouPricingConfig): boolean {
  return (
    config.defaultRate !== null ||
    config.rules.length > 0 ||
    config.geofences.some(
      (geofence) => geofence.costPerUnit !== null || geofence.sessionFee !== null,
    )
  );
}

const TOU_SAMPLE_CHUNK_SIZE = 10;

/**
 * 应用 TOU 费用批量计算（ADR-0008）。
 * 无任何电价配置时直接返回空 Map（零额外查询）；仅为有采样的充电过程输出结果。
 */
export async function getAppTouCostMap(
  carId: number,
  chargingProcessIds: readonly number[],
): Promise<Map<number, TouCostResult>> {
  const result = new Map<number, TouCostResult>();
  const ids = [...new Set(chargingProcessIds)].filter((id) => Number.isInteger(id) && id > 0);
  if (ids.length === 0) return result;

  const config = await loadPricingConfig();
  if (!hasAnyPriceSource(config)) return result;

  const positionsPromise = chargingCostRepository.selectChargePositions(carId, ids);
  const bucketRows: Array<
    Awaited<ReturnType<typeof chargingCostRepository.selectTouBuckets>>[number]
  > = [];
  for (let index = 0; index < ids.length; index += TOU_SAMPLE_CHUNK_SIZE) {
    const chunk = ids.slice(index, index + TOU_SAMPLE_CHUNK_SIZE);
    const rows = await chargingCostRepository.selectTouBuckets(carId, chunk, MAX_RAW_ROWS);
    bucketRows.push(...rows);
  }
  const positionRows = await positionsPromise;

  const bucketsByProcess = new Map<number, TouEnergyBucket[]>();
  const dcByProcess = new Map<number, boolean>();
  const expectedEnergyByProcess = new Map<number, number>();
  for (const row of bucketRows) {
    const energyKwh = toNumberOrNull(row.energy_kwh);
    if (energyKwh === null || energyKwh <= 1e-9) continue;
    const bucket: TouEnergyBucket = {
      weekdayBit: row.weekday_bit,
      hour: row.hour,
      energyKwh,
    };
    const existing = bucketsByProcess.get(row.charging_process_id);
    if (existing) existing.push(bucket);
    else bucketsByProcess.set(row.charging_process_id, [bucket]);
    if (row.is_dc === true) dcByProcess.set(row.charging_process_id, true);
    const expected = toNumberOrNull(row.process_energy_added);
    if (expected !== null && expected > 0)
      expectedEnergyByProcess.set(row.charging_process_id, expected);
  }

  const positionByProcess = new Map<number, TouGeoPoint>();
  for (const row of positionRows) {
    const latitude = toNumberOrNull(row.latitude);
    const longitude = toNumberOrNull(row.longitude);
    if (latitude !== null && longitude !== null) {
      positionByProcess.set(row.charging_process_id, { latitude, longitude });
    }
  }

  for (const id of ids) {
    const buckets = bucketsByProcess.get(id);
    if (!buckets || buckets.length === 0) continue;
    const cost = computeTouCostForBuckets({
      buckets,
      isDc: dcByProcess.get(id) === true,
      position: positionByProcess.get(id) ?? null,
      config,
      expectedEnergyKwh: expectedEnergyByProcess.get(id) ?? null,
    });
    if (cost) result.set(id, cost);
  }
  return result;
}

/** 单车充电记录的有效费用明细（含覆盖备注/单价与 TOU 拆解） */
export async function getCostDetail(carId: number, chargingProcessId: number): Promise<CostDetail> {
  const target = await chargingCostRepository.selectCostTarget(carId, chargingProcessId);
  if (!target) throw chargeNotFound(chargingProcessId);

  const [override, appTouMap] = await Promise.all([
    chargingCostRepository.selectAppOverride(chargingProcessId),
    getAppTouCostMap(carId, [chargingProcessId]),
  ]);
  const appTou = appTouMap.get(chargingProcessId) ?? null;
  const info = resolveCostInfo({
    appOverrideCost: override ? Number(override.totalCost) : null,
    teslamateOverrideCost: toNumberOrNull(target.teslamate_override_cost),
    appTouCost: appTou?.amountYuan ?? null,
    touCost: toNumberOrNull(target.cost_tou),
    baseCost: toNumberOrNull(target.base_cost),
  });
  const usedAppTou = info.source === 'app_tou' && appTou !== null;

  return {
    ...info,
    note: override?.note ?? null,
    unitPrice:
      override?.unitPrice != null
        ? Number(override.unitPrice)
        : toNumberOrNull(target.teslamate_override_rate),
    breakdown: usedAppTou ? appTou.breakdown : null,
    sessionFeeYuan: usedAppTou ? appTou.sessionFeeYuan : null,
  };
}

async function loadCostConfigStatus(): Promise<ChargingCostStatus> {
  const [row, config] = await Promise.all([
    chargingCostRepository.selectCostStatus(),
    loadPricingConfig(),
  ]);
  const tmGeofenceCount = row?.geofence_count ?? 0;
  const tmTouRateCount = row?.tou_rate_count ?? 0;
  const tmDefaultRate = toNumberOrNull(row?.default_rate ?? null);

  const appGeofenceCount = config.geofences.length;
  const appTouRateCount = config.rules.length;
  const appDefaultRate = config.defaultRate;
  const appConfigured =
    appTouRateCount > 0 ||
    appDefaultRate !== null ||
    config.geofences.some((geofence) => geofence.costPerUnit !== null);

  return {
    geofenceCount: appGeofenceCount + tmGeofenceCount,
    touRateCount: appTouRateCount + tmTouRateCount,
    defaultRate: appDefaultRate ?? tmDefaultRate,
    configured: appConfigured || tmTouRateCount > 0 || tmDefaultRate !== null,
    app: {
      geofenceCount: appGeofenceCount,
      touRateCount: appTouRateCount,
      defaultRate: appDefaultRate,
      configured: appConfigured,
    },
    teslamate: {
      geofenceCount: tmGeofenceCount,
      touRateCount: tmTouRateCount,
      defaultRate: tmDefaultRate,
    },
  };
}

export async function upsertOverride(
  chargingProcessId: number,
  body: CostOverrideBody,
): Promise<CostOverrideResponse> {
  const target = await chargingCostRepository.selectCostTarget(body.carId, chargingProcessId);
  if (!target) throw chargeNotFound(chargingProcessId);

  const saved = await chargingCostRepository.upsertAppOverride(chargingProcessId, {
    totalCost: roundTo(body.totalCost, 4),
    unitPrice:
      body.unitPrice === undefined || body.unitPrice === null ? null : roundTo(body.unitPrice, 4),
    note: body.note === undefined || body.note === null || body.note === '' ? null : body.note,
  });

  invalidateCostCaches();
  return {
    chargingProcessId: saved.chargingProcessId,
    totalCost: Number(saved.totalCost),
    unitPrice: saved.unitPrice === null ? null : Number(saved.unitPrice),
    note: saved.note,
    updatedAt: toIsoOrNull(saved.updatedAt) ?? new Date(0).toISOString(),
  };
}

export async function removeOverride(
  carId: number,
  chargingProcessId: number,
): Promise<{ chargingProcessId: number; removed: boolean }> {
  const target = await chargingCostRepository.selectCostTarget(carId, chargingProcessId);
  if (!target) throw chargeNotFound(chargingProcessId);
  const removed = await chargingCostRepository.deleteAppOverride(chargingProcessId);
  invalidateCostCaches();
  return { chargingProcessId, removed: removed > 0 };
}

export async function getCostConfigStatus(options: CacheOptions = {}): Promise<ChargingCostStatus> {
  return cached(
    buildCacheKey('charging-cost', 'status', 1),
    CACHE_TTL_MS.settings,
    options.bypassCache,
    loadCostConfigStatus,
  );
}

/* ============================ 围栏配置 CRUD ============================ */

function normalizeOptionalNumber(value: number | null | undefined): number | null {
  return value === undefined || value === null ? null : value;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function mapGeofence(row: {
  id: number;
  name: string;
  latitude: unknown;
  longitude: unknown;
  radiusM: number;
  costPerUnit: unknown;
  sessionFee: unknown;
  createdAt: Date;
  updatedAt: Date;
  _count: { touRates: number };
}): ChargingGeofenceItem {
  return {
    id: row.id,
    name: row.name,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    radiusM: row.radiusM,
    costPerUnit: row.costPerUnit === null ? null : Number(row.costPerUnit),
    sessionFee: row.sessionFee === null ? null : Number(row.sessionFee),
    billingType: 'per_kwh',
    ruleCount: row._count.touRates,
    createdAt: toIsoOrNull(row.createdAt) ?? new Date(0).toISOString(),
    updatedAt: toIsoOrNull(row.updatedAt) ?? new Date(0).toISOString(),
  };
}

function mapTouRate(row: {
  id: number;
  geofenceId: number | null;
  hourStart: number;
  hourEnd: number;
  rate: unknown;
  weekdayMask: number;
  applyToDc: boolean;
  label: string | null;
  createdAt: Date;
  updatedAt: Date;
  geofence: { name: string } | null;
}): TouRateItem {
  return {
    id: row.id,
    geofenceId: row.geofenceId,
    geofenceName: row.geofence?.name ?? null,
    hourStart: row.hourStart,
    hourEnd: row.hourEnd,
    rate: Number(row.rate),
    weekdayMask: row.weekdayMask,
    applyToDc: row.applyToDc,
    label: row.label,
    createdAt: toIsoOrNull(row.createdAt) ?? new Date(0).toISOString(),
    updatedAt: toIsoOrNull(row.updatedAt) ?? new Date(0).toISOString(),
  };
}

export async function listGeofences(): Promise<ChargingGeofenceListResponse> {
  const rows = await chargingCostRepository.listGeofencesWithRuleCount();
  return { items: rows.map(mapGeofence) };
}

function roundOptional(value: number | null | undefined, digits: number): number | null {
  const normalized = normalizeOptionalNumber(value);
  return normalized === null ? null : roundTo(normalized, digits);
}

function geofenceData(body: GeofenceBody) {
  return {
    name: body.name.trim(),
    latitude: roundTo(body.latitude, 6),
    longitude: roundTo(body.longitude, 6),
    radiusM: body.radiusM,
    costPerUnit: roundOptional(body.costPerUnit, 4),
    sessionFee: roundOptional(body.sessionFee, 2),
  };
}

export async function createGeofence(body: GeofenceBody): Promise<ChargingGeofenceItem> {
  const saved = await chargingCostRepository.createGeofence(geofenceData(body));
  invalidateCostCaches();
  return mapGeofence(saved);
}

export async function updateGeofence(
  id: number,
  body: GeofenceBody,
): Promise<ChargingGeofenceItem> {
  const existing = await chargingCostRepository.findGeofence(id);
  if (!existing) throw geofenceNotFound(id);
  const saved = await chargingCostRepository.updateGeofence(id, geofenceData(body));
  invalidateCostCaches();
  return mapGeofence(saved);
}

export async function removeGeofence(
  id: number,
): Promise<{ id: number; removed: boolean; removedRules: number }> {
  const existing = await chargingCostRepository.findGeofence(id);
  if (!existing) throw geofenceNotFound(id);
  const removedRules = await chargingCostRepository.countGeofenceRules(id);
  await chargingCostRepository.deleteGeofence(id);
  invalidateCostCaches();
  return { id, removed: true, removedRules };
}

/* ============================ 时段规则 CRUD ============================ */

export async function listTouRates(): Promise<TouRateListResponse> {
  const rows = await chargingCostRepository.listTouRatesWithGeofence();
  return { items: rows.map(mapTouRate) };
}

async function assertNoRuleOverlap(
  geofenceId: number | null,
  hourStart: number,
  hourEnd: number,
  excludeId?: number,
): Promise<void> {
  const existing = await chargingCostRepository.listRulesInScope(geofenceId, excludeId);
  for (const rule of existing) {
    if (intervalsOverlap(rule.hourStart, rule.hourEnd, hourStart, hourEnd)) {
      throw rateOverlap(rule.id, rule.hourStart, rule.hourEnd);
    }
  }
}

async function assertGeofenceExists(geofenceId: number | null): Promise<void> {
  if (geofenceId === null) return;
  const geofence = await chargingCostRepository.findGeofence(geofenceId);
  if (!geofence) throw geofenceMissing(geofenceId);
}

function normalizeRateBody(body: TouRateBody) {
  return {
    geofenceId: body.geofenceId ?? null,
    hourStart: body.hourStart,
    hourEnd: body.hourEnd,
    rate: roundTo(body.rate, 4),
    weekdayMask: body.weekdayMask ?? 127,
    applyToDc: body.applyToDc ?? true,
    label: normalizeOptionalText(body.label),
  };
}

export async function createTouRate(body: TouRateBody): Promise<TouRateItem> {
  const data = normalizeRateBody(body);
  await assertGeofenceExists(data.geofenceId);
  await assertNoRuleOverlap(data.geofenceId, data.hourStart, data.hourEnd);
  const saved = await chargingCostRepository.createTouRate(data);
  invalidateCostCaches();
  return mapTouRate(saved);
}

export async function updateTouRate(id: number, body: TouRateBody): Promise<TouRateItem> {
  const existing = await chargingCostRepository.findTouRate(id);
  if (!existing) throw touRateNotFound(id);
  const data = normalizeRateBody(body);
  await assertGeofenceExists(data.geofenceId);
  await assertNoRuleOverlap(data.geofenceId, data.hourStart, data.hourEnd, id);
  const saved = await chargingCostRepository.updateTouRate(id, data);
  invalidateCostCaches();
  return mapTouRate(saved);
}

export async function removeTouRate(id: number): Promise<{ id: number; removed: boolean }> {
  const existing = await chargingCostRepository.findTouRate(id);
  if (!existing) throw touRateNotFound(id);
  await chargingCostRepository.deleteTouRate(id);
  invalidateCostCaches();
  return { id, removed: true };
}

/* ============================ 默认电价设置 ============================ */

export async function getChargingSettings(): Promise<ChargingSettingsResponse> {
  const row = await chargingCostRepository.getChargingSettings();
  return {
    defaultRate: row?.defaultRate == null ? null : Number(row.defaultRate),
    updatedAt: toIsoOrNull(row?.updatedAt ?? null),
  };
}

export async function updateChargingSettings(
  body: ChargingSettingsBody,
): Promise<ChargingSettingsResponse> {
  const defaultRate = body.defaultRate === null ? null : roundTo(body.defaultRate, 4);
  const saved = await chargingCostRepository.upsertChargingSettings(defaultRate);
  invalidateCostCaches();
  return {
    defaultRate: saved.defaultRate === null ? null : Number(saved.defaultRate),
    updatedAt: toIsoOrNull(saved.updatedAt),
  };
}

/** 费用配置/覆盖写入后：主动失效充电列表/详情、统计与费用配置相关缓存 */
function invalidateCostCaches(): void {
  cache.invalidatePrefix('insight:charge:');
  cache.invalidatePrefix('insight:stats:');
  cache.invalidatePrefix('insight:charging-cost:');
  // 围栏名称/坐标同时用于停留点命名（location 模块），一并失效
  cache.invalidatePrefix('insight:location:');
}
