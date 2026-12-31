import { toUtcTimestamp } from '../../common/utils/index.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { getPrisma } from '../../infra/prisma/index.js';
import { loadSql, readOnlyQuery } from '../../infra/teslamate/index.js';
import type { AlertContextRow, AlertRuleRow, AlertRow } from './alert.types.js';

/** 只读：告警评估上下文（最近位置/电量、最近行程、未闭环充电） */
export async function selectAlertContext(
  carId: number,
  from: Date,
  to: Date,
): Promise<AlertContextRow | null> {
  const rows = await readOnlyQuery<AlertContextRow>(
    loadSql('alert/context.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'report', maxRows: 1 },
  );
  return rows[0] ?? null;
}

/** app.alert_rules（本项目自建表，可读写） */
export async function listRuleRows(): Promise<AlertRuleRow[]> {
  const rows = await getPrisma().alertRule.findMany();
  return rows.map((row) => ({
    code: row.code,
    enabled: row.enabled,
    threshold: row.threshold,
    channels: row.channels,
    updatedAt: row.updatedAt,
  }));
}

export async function upsertRule(
  code: string,
  data: { enabled: boolean; threshold: Record<string, number>; channels: string[] },
): Promise<AlertRuleRow> {
  const row = await getPrisma().alertRule.upsert({
    where: { code },
    create: {
      code,
      enabled: data.enabled,
      threshold: data.threshold,
      channels: data.channels,
    },
    update: {
      enabled: data.enabled,
      threshold: data.threshold,
      channels: data.channels,
    },
  });
  return {
    code: row.code,
    enabled: row.enabled,
    threshold: row.threshold,
    channels: row.channels,
    updatedAt: row.updatedAt,
  };
}

/** app.alerts（本项目自建表，可读写） */
export async function listAlertRows(carId: number, limit: number): Promise<AlertRow[]> {
  const rows = await getPrisma().alert.findMany({
    where: { carId },
    orderBy: [{ triggeredAt: 'desc' }, { id: 'desc' }],
    take: limit,
  });
  return rows.map((row) => ({
    id: row.id,
    ruleCode: row.ruleCode,
    carId: row.carId,
    severity: row.severity,
    message: row.message,
    payload: row.payload,
    triggeredAt: row.triggeredAt,
    acknowledgedAt: row.acknowledgedAt,
  }));
}

export async function countUnacknowledgedAlerts(carId: number): Promise<number> {
  return getPrisma().alert.count({ where: { carId, acknowledgedAt: null } });
}

/** 去重查询：同一规则在 dedupe 窗口内是否已有告警（无论是否已确认，避免确认后每轮重复推送） */
export async function findRecentAlert(
  carId: number,
  ruleCode: string,
  since: Date,
): Promise<AlertRow | null> {
  const row = await getPrisma().alert.findFirst({
    where: {
      carId,
      ruleCode,
      triggeredAt: { gte: since },
    },
    orderBy: [{ triggeredAt: 'desc' }, { id: 'desc' }],
  });
  if (!row) return null;
  return {
    id: row.id,
    ruleCode: row.ruleCode,
    carId: row.carId,
    severity: row.severity,
    message: row.message,
    payload: row.payload,
    triggeredAt: row.triggeredAt,
    acknowledgedAt: row.acknowledgedAt,
  };
}

export async function insertAlert(data: {
  carId: number;
  ruleCode: string;
  severity: string;
  message: string;
  payload: Record<string, unknown>;
  triggeredAt: Date;
}): Promise<AlertRow> {
  const row = await getPrisma().alert.create({
    data: {
      carId: data.carId,
      ruleCode: data.ruleCode,
      severity: data.severity,
      message: data.message,
      payload: data.payload as Prisma.InputJsonValue,
      triggeredAt: data.triggeredAt,
    },
  });
  return {
    id: row.id,
    ruleCode: row.ruleCode,
    carId: row.carId,
    severity: row.severity,
    message: row.message,
    payload: row.payload,
    triggeredAt: row.triggeredAt,
    acknowledgedAt: row.acknowledgedAt,
  };
}

export async function findAlertById(id: number, carId: number): Promise<AlertRow | null> {
  const row = await getPrisma().alert.findFirst({ where: { id, carId } });
  if (!row) return null;
  return {
    id: row.id,
    ruleCode: row.ruleCode,
    carId: row.carId,
    severity: row.severity,
    message: row.message,
    payload: row.payload,
    triggeredAt: row.triggeredAt,
    acknowledgedAt: row.acknowledgedAt,
  };
}

export async function acknowledgeAlertById(id: number, acknowledgedAt: Date): Promise<AlertRow> {
  const row = await getPrisma().alert.update({ where: { id }, data: { acknowledgedAt } });
  return {
    id: row.id,
    ruleCode: row.ruleCode,
    carId: row.carId,
    severity: row.severity,
    message: row.message,
    payload: row.payload,
    triggeredAt: row.triggeredAt,
    acknowledgedAt: row.acknowledgedAt,
  };
}

/** SOH 评估输入：满充快照 + 标称续航配置（app 自建表） */
export async function selectSohInputs(carId: number): Promise<{
  snapshots: Array<{ capturedAt: Date; soc: number | null; ratedRangeKm: number | null }>;
  nominalRatedRangeKm: number | null;
}> {
  const [snapshots, profile] = await Promise.all([
    getPrisma().batterySnapshot.findMany({
      where: { carId },
      orderBy: [{ capturedAt: 'asc' }, { id: 'asc' }],
    }),
    getPrisma().carProfile.findUnique({ where: { carId } }),
  ]);
  return {
    snapshots: snapshots.map((snapshot) => ({
      capturedAt: snapshot.capturedAt,
      soc: snapshot.soc,
      ratedRangeKm: snapshot.ratedRangeKm === null ? null : Number(snapshot.ratedRangeKm),
    })),
    nominalRatedRangeKm:
      profile?.nominalRatedRangeKm === null || profile?.nominalRatedRangeKm === undefined
        ? null
        : Number(profile.nominalRatedRangeKm),
  };
}
