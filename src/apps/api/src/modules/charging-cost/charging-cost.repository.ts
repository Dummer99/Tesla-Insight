import { getPrisma } from '../../infra/prisma/index.js';
import { loadSql, readOnlyQuery } from '../../infra/teslamate/index.js';
import type {
  ChargePositionRow,
  CostStatusRow,
  CostTargetRow,
  TouBucketRow,
} from './charging-cost.types.js';

/** 只读：TeslaMate 侧费用来源（charging_processes / TOU / 公开覆盖表） */
export async function selectCostTarget(
  carId: number,
  chargingProcessId: number,
): Promise<CostTargetRow | null> {
  const rows = await readOnlyQuery<CostTargetRow>(
    loadSql('charging-cost/cost-target.sql'),
    [carId, chargingProcessId],
    { carId, chargingProcessId },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? null;
}

export async function selectCostStatus(): Promise<CostStatusRow | null> {
  const rows = await readOnlyQuery<CostStatusRow>(
    loadSql('charging-cost/cost-status.sql'),
    [],
    { carId: 1 },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? null;
}

/** 只读：应用 TOU 计算用小时电量桶（SQL 聚合，按主键数组范围；ADR-0006/0008） */
export async function selectTouBuckets(
  carId: number,
  chargingProcessIds: readonly number[],
  limit: number,
): Promise<TouBucketRow[]> {
  return readOnlyQuery<TouBucketRow>(
    loadSql('charging-cost/tou-buckets.sql'),
    [carId, [...chargingProcessIds], limit],
    { carId, chargingProcessIds },
    { kind: 'interactive', maxRows: limit },
  );
}

/** 只读：充电起始位置（用于匹配应用电价围栏） */
export async function selectChargePositions(
  carId: number,
  chargingProcessIds: readonly number[],
): Promise<ChargePositionRow[]> {
  return readOnlyQuery<ChargePositionRow>(
    loadSql('charging-cost/charge-positions.sql'),
    [carId, [...chargingProcessIds]],
    { carId, chargingProcessIds },
    { kind: 'interactive', maxRows: 5000 },
  );
}

/** app.charge_cost_overrides（本项目自建表，可读写） */
export async function selectAppOverrides(chargingProcessIds: readonly number[]) {
  if (chargingProcessIds.length === 0) return [];
  return getPrisma().chargeCostOverride.findMany({
    where: { chargingProcessId: { in: [...chargingProcessIds] } },
  });
}

export async function selectAppOverride(chargingProcessId: number) {
  return getPrisma().chargeCostOverride.findUnique({ where: { chargingProcessId } });
}

export async function upsertAppOverride(
  chargingProcessId: number,
  data: { totalCost: number; unitPrice: number | null; note: string | null },
) {
  const { totalCost, unitPrice, note } = data;
  return getPrisma().chargeCostOverride.upsert({
    where: { chargingProcessId },
    create: {
      chargingProcessId,
      totalCost,
      unitPrice,
      note,
      source: 'manual',
    },
    update: { totalCost, unitPrice, note, source: 'manual' },
  });
}

export async function deleteAppOverride(chargingProcessId: number): Promise<number> {
  const result = await getPrisma().chargeCostOverride.deleteMany({
    where: { chargingProcessId },
  });
  return result.count;
}

/* ============================ 应用电价配置（ADR-0008，app schema 可读写） ============================ */

const GEOFENCE_RULE_COUNT = { _count: { select: { touRates: true } } } as const;

export async function listPricingGeofences() {
  return getPrisma().chargingGeofence.findMany({ orderBy: { id: 'asc' } });
}

export async function listGeofencesWithRuleCount() {
  return getPrisma().chargingGeofence.findMany({
    include: GEOFENCE_RULE_COUNT,
    orderBy: { id: 'asc' },
  });
}

export async function findGeofence(id: number) {
  return getPrisma().chargingGeofence.findUnique({ where: { id } });
}

export async function createGeofence(data: {
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  costPerUnit: number | null;
  sessionFee: number | null;
}) {
  return getPrisma().chargingGeofence.create({
    data: { ...data, billingType: 'per_kwh' },
    include: GEOFENCE_RULE_COUNT,
  });
}

export async function updateGeofence(
  id: number,
  data: {
    name: string;
    latitude: number;
    longitude: number;
    radiusM: number;
    costPerUnit: number | null;
    sessionFee: number | null;
  },
) {
  return getPrisma().chargingGeofence.update({
    where: { id },
    data: { ...data, billingType: 'per_kwh' },
    include: GEOFENCE_RULE_COUNT,
  });
}

export async function countGeofenceRules(id: number): Promise<number> {
  return getPrisma().touRate.count({ where: { geofenceId: id } });
}

export async function deleteGeofence(id: number) {
  return getPrisma().chargingGeofence.delete({ where: { id } });
}

export async function listPricingRules() {
  return getPrisma().touRate.findMany({ orderBy: { id: 'asc' } });
}

export async function listTouRatesWithGeofence() {
  return getPrisma().touRate.findMany({
    include: { geofence: { select: { name: true } } },
    orderBy: [{ geofenceId: 'asc' }, { hourStart: 'asc' }, { id: 'asc' }],
  });
}

export async function findTouRate(id: number) {
  return getPrisma().touRate.findUnique({
    where: { id },
    include: { geofence: { select: { name: true } } },
  });
}

export async function listRulesInScope(geofenceId: number | null, excludeId?: number) {
  return getPrisma().touRate.findMany({
    where: {
      geofenceId,
      ...(excludeId !== undefined ? { id: { not: excludeId } } : {}),
    },
    orderBy: { id: 'asc' },
  });
}

export interface TouRateData {
  geofenceId: number | null;
  hourStart: number;
  hourEnd: number;
  rate: number;
  weekdayMask: number;
  applyToDc: boolean;
  label: string | null;
}

export async function createTouRate(data: TouRateData) {
  return getPrisma().touRate.create({
    data,
    include: { geofence: { select: { name: true } } },
  });
}

export async function updateTouRate(id: number, data: TouRateData) {
  return getPrisma().touRate.update({
    where: { id },
    data,
    include: { geofence: { select: { name: true } } },
  });
}

export async function deleteTouRate(id: number) {
  return getPrisma().touRate.delete({ where: { id } });
}

export async function getChargingSettings() {
  return getPrisma().chargingSettings.findUnique({ where: { id: true } });
}

export async function upsertChargingSettings(defaultRate: number | null) {
  return getPrisma().chargingSettings.upsert({
    where: { id: true },
    create: { id: true, defaultRate },
    update: { defaultRate },
  });
}
