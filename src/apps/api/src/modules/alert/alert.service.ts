import {
  ERROR_CODES,
  SOH_MIN_SOC,
  type AlertAcknowledgeResponse,
  type AlertEvaluateResponse,
  type AlertItem,
  type AlertRuleCode,
  type AlertRuleItem,
  type AlertRuleUpdateRequest,
  type AlertRulesResponse,
  type AlertSeverity,
  type AlertsResponse,
} from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import { toIsoOrNull } from '../../common/utils/index.js';
import { notifyAlert, selectWebhookTargets } from '../../infra/notifier/index.js';
import { getCarSummary } from '../car/index.js';
import { listMaintenance } from '../maintenance/index.js';
import { computeBatterySoh } from '../metric/index.js';
import * as alertRepository from './alert.repository.js';
import { evaluateAlertRules } from './alert.rules.js';
import {
  ALERT_RULE_DEFINITIONS,
  getRuleDefinition,
  type AlertContext,
  type AlertRow,
  type AlertRuleRow,
  type MaintenanceAlertItem,
  type ResolvedAlertRule,
} from './alert.types.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** 滑动回看窗口：告警评估读取最近 400 天的数据 */
const LOOKBACK_DAYS = 400;
/** 同一规则 24 小时内存在未确认告警时不重复创建 */
const ALERT_DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;
const ALLOWED_CHANNELS = new Set(['in_app', 'feishu', 'wecom']);

function asNumberRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const strings = value.filter((item): item is string => typeof item === 'string');
  return strings.length > 0 ? strings : null;
}

function parseDate(value: Date | string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function mapAlertRow(row: AlertRow): AlertItem {
  const severity: AlertSeverity = row.severity === 'info' ? 'info' : 'warn';
  return {
    id: row.id,
    ruleCode: row.ruleCode,
    carId: row.carId,
    severity,
    message: row.message,
    payload:
      row.payload !== null && typeof row.payload === 'object' && !Array.isArray(row.payload)
        ? (row.payload as Record<string, unknown>)
        : null,
    triggeredAt: toIsoOrNull(row.triggeredAt) ?? new Date(0).toISOString(),
    acknowledgedAt: toIsoOrNull(row.acknowledgedAt),
  };
}

function buildRuleItems(rows: readonly AlertRuleRow[]): AlertRuleItem[] {
  const byCode = new Map(rows.map((row) => [row.code, row]));
  return ALERT_RULE_DEFINITIONS.map((definition) => {
    const row = byCode.get(definition.code);
    const storedThreshold = asNumberRecord(row?.threshold);
    const threshold: Record<string, number> = {};
    for (const [key, defaultValue] of Object.entries(definition.defaultThreshold)) {
      const stored = storedThreshold[key];
      threshold[key] =
        typeof stored === 'number' && Number.isFinite(stored) ? stored : defaultValue;
    }
    return {
      code: definition.code,
      name: definition.name,
      description: definition.description,
      enabled: row?.enabled ?? true,
      threshold,
      defaultThreshold: definition.defaultThreshold,
      channels: asStringArray(row?.channels) ?? definition.defaultChannels,
      updatedAt: row ? (toIsoOrNull(row.updatedAt) ?? null) : null,
    };
  });
}

export async function getRules(): Promise<AlertRulesResponse> {
  const rows = await alertRepository.listRuleRows();
  return { items: buildRuleItems(rows) };
}

export async function updateRule(
  code: AlertRuleCode,
  body: AlertRuleUpdateRequest,
): Promise<AlertRuleItem> {
  const definition = getRuleDefinition(code);
  if (!definition) {
    throw new AppError(ERROR_CODES.NOT_FOUND, `告警规则不存在: ${code}`, 404);
  }
  const rows = await alertRepository.listRuleRows();
  const current = buildRuleItems(rows).find((item) => item.code === code);
  if (!current) {
    throw new AppError(ERROR_CODES.NOT_FOUND, `告警规则不存在: ${code}`, 404);
  }

  const nextThreshold: Record<string, number> = { ...current.threshold };
  if (body.threshold) {
    for (const [key, value] of Object.entries(body.threshold)) {
      if (!(key in definition.defaultThreshold)) {
        throw new AppError(ERROR_CODES.VALIDATION_ERROR, `未知阈值字段: ${key}`, 400, {
          allowed: Object.keys(definition.defaultThreshold),
        });
      }
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new AppError(ERROR_CODES.VALIDATION_ERROR, `阈值 ${key} 必须为数字`, 400);
      }
      nextThreshold[key] = value;
    }
  }

  const channels = body.channels ?? current.channels;
  for (const channel of channels) {
    if (!ALLOWED_CHANNELS.has(channel)) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, `不支持的推送通道: ${channel}`, 400);
    }
  }

  await alertRepository.upsertRule(code, {
    enabled: body.enabled ?? current.enabled,
    threshold: nextThreshold,
    channels,
  });
  const refreshed = buildRuleItems(await alertRepository.listRuleRows()).find(
    (item) => item.code === code,
  );
  if (!refreshed) {
    throw new AppError(ERROR_CODES.INTERNAL_ERROR, '规则保存失败', 500);
  }
  return refreshed;
}

async function buildAlertContext(
  carId: number,
  now: Date,
): Promise<{
  context: AlertContext;
  rules: ResolvedAlertRule[];
}> {
  const car = await getCarSummary(carId);
  const from = new Date(now.getTime() - LOOKBACK_DAYS * DAY_MS);
  const to = new Date(now.getTime() + DAY_MS);

  const [contextRow, ruleItems, sohInputs, maintenance] = await Promise.all([
    alertRepository.selectAlertContext(carId, from, to),
    getRules(),
    alertRepository.selectSohInputs(carId),
    listMaintenance(carId),
  ]);

  const sohSeries =
    sohInputs.nominalRatedRangeKm === null
      ? []
      : sohInputs.snapshots.flatMap((snapshot) => {
          if ((snapshot.soc ?? 0) < SOH_MIN_SOC || snapshot.ratedRangeKm === null) return [];
          const sohPct = computeBatterySoh({
            ratedRangeKm: snapshot.ratedRangeKm,
            nominalRangeKm: sohInputs.nominalRatedRangeKm,
          });
          return sohPct === null ? [] : [{ capturedAt: snapshot.capturedAt, sohPct }];
        });

  const maintenanceItems: MaintenanceAlertItem[] = maintenance.items.map((item) => ({
    id: item.id,
    type: item.type,
    title: item.title,
    dueAt: parseDate(item.dueAt),
    dueOdometerKm: item.dueOdometerKm,
  }));

  const context: AlertContext = {
    carId,
    now,
    latestSoc: contextRow?.latest_soc ?? null,
    lastPositionAt: parseDate(contextRow?.last_position_utc),
    openChargeStart: parseDate(contextRow?.open_charge_start_utc),
    lastDriveAt: parseDate(contextRow?.last_drive_utc),
    sohSeries,
    odometerKm: car.odometerKm,
    maintenance: maintenanceItems,
  };

  const rules: ResolvedAlertRule[] = ruleItems.items.map((item) => ({
    code: item.code,
    enabled: item.enabled,
    threshold: item.threshold,
    channels: item.channels,
  }));

  return { context, rules };
}

/**
 * 评估并落库告警（定时任务与手动触发共用）：
 * 幂等：同一规则 24 小时内已创建过告警（含已确认）则不重复创建；新建告警后按配置的 Webhook 通道推送。
 */
export async function evaluateAlerts(carId: number): Promise<AlertEvaluateResponse> {
  const now = new Date();
  const { context, rules } = await buildAlertContext(carId, now);
  const candidates = evaluateAlertRules(context, rules);
  const createdRows: AlertRow[] = [];

  for (const candidate of candidates) {
    const since = new Date(now.getTime() - ALERT_DEDUPE_WINDOW_MS);
    const existing = await alertRepository.findRecentAlert(carId, candidate.ruleCode, since);
    if (existing) continue;
    const row = await alertRepository.insertAlert({
      carId,
      ruleCode: candidate.ruleCode,
      severity: candidate.severity,
      message: candidate.message,
      payload: candidate.payload,
      triggeredAt: now,
    });
    createdRows.push(row);
    const targets = selectWebhookTargets(candidate.channels);
    if (targets.length > 0) {
      await notifyAlert(
        {
          ruleCode: row.ruleCode,
          severity: row.severity,
          message: row.message,
          carId,
          triggeredAt: row.triggeredAt.toISOString(),
        },
        targets,
      );
    }
  }

  return {
    carId,
    evaluatedAt: now.toISOString(),
    created: createdRows.length,
    triggered: candidates.length,
    alerts: createdRows.map(mapAlertRow),
  };
}

export async function listAlerts(carId: number, limit = 50): Promise<AlertsResponse> {
  const [rows, unacknowledgedCount] = await Promise.all([
    alertRepository.listAlertRows(carId, limit),
    alertRepository.countUnacknowledgedAlerts(carId),
  ]);
  return { items: rows.map(mapAlertRow), unacknowledgedCount };
}

export async function acknowledgeAlert(
  carId: number,
  id: number,
): Promise<AlertAcknowledgeResponse> {
  const existing = await alertRepository.findAlertById(id, carId);
  if (!existing) {
    throw new AppError(ERROR_CODES.NOT_FOUND, '告警不存在', 404, { id });
  }
  if (existing.acknowledgedAt) {
    return {
      id,
      acknowledgedAt: toIsoOrNull(existing.acknowledgedAt) ?? new Date().toISOString(),
    };
  }
  const acknowledgedAt = new Date();
  await alertRepository.acknowledgeAlertById(id, acknowledgedAt);
  return { id, acknowledgedAt: acknowledgedAt.toISOString() };
}
