import type { AlertRuleCode, AlertSeverity, MaintenanceType } from '@tesla-insight/shared';

export interface AlertRuleDefinition {
  code: AlertRuleCode;
  name: string;
  description: string;
  defaultThreshold: Record<string, number>;
  defaultChannels: string[];
}

/** 规则目录（固定；阈值可由 app.alert_rules 覆盖） */
export const ALERT_RULE_DEFINITIONS: ReadonlyArray<AlertRuleDefinition> = [
  {
    code: 'LOW_BATTERY',
    name: '低电量提醒',
    description: '最近采样电量低于阈值且当前未在充电',
    defaultThreshold: { socPct: 20 },
    defaultChannels: ['in_app'],
  },
  {
    code: 'CHARGING_INCOMPLETE',
    name: '充电异常未闭环',
    description: '存在长时间未结束（end_date 为空）的充电过程',
    defaultThreshold: { hours: 6 },
    defaultChannels: ['in_app'],
  },
  {
    code: 'LONG_PARKED',
    name: '长时间停放',
    description: '超过 N 天没有任何行程记录',
    defaultThreshold: { days: 7 },
    defaultChannels: ['in_app'],
  },
  {
    code: 'SOH_DROP',
    name: '电池健康下降',
    description: '相邻满充样本 SOH 下降超过阈值（百分点）',
    defaultThreshold: { dropPct: 1 },
    defaultChannels: ['in_app'],
  },
  {
    code: 'MAINTENANCE_DUE',
    name: '保养提醒',
    description: '保养项目到期（距到期日或到期里程在阈值内）',
    defaultThreshold: { leadDays: 7, leadKm: 500 },
    defaultChannels: ['in_app'],
  },
  {
    code: 'INSURANCE_EXPIRY',
    name: '保险到期',
    description: '保险记录距到期日不足 leadDays 天',
    defaultThreshold: { leadDays: 30 },
    defaultChannels: ['in_app'],
  },
  {
    code: 'INSPECTION_EXPIRY',
    name: '年检到期',
    description: '年检记录距到期日不足 leadDays 天',
    defaultThreshold: { leadDays: 30 },
    defaultChannels: ['in_app'],
  },
];

export const ALERT_RULE_CODES: readonly AlertRuleCode[] = ALERT_RULE_DEFINITIONS.map(
  (definition) => definition.code,
);

export function getRuleDefinition(code: string): AlertRuleDefinition | null {
  return ALERT_RULE_DEFINITIONS.find((definition) => definition.code === code) ?? null;
}

export interface ResolvedAlertRule {
  code: AlertRuleCode;
  enabled: boolean;
  threshold: Record<string, number>;
  channels: string[];
}

export interface MaintenanceAlertItem {
  id: number;
  type: MaintenanceType;
  title: string;
  dueAt: Date | null;
  dueOdometerKm: number | null;
}

/** 告警评估上下文（由 service 聚合读库结果后传入纯函数） */
export interface AlertContext {
  carId: number;
  now: Date;
  latestSoc: number | null;
  lastPositionAt: Date | null;
  openChargeStart: Date | null;
  lastDriveAt: Date | null;
  sohSeries: Array<{ capturedAt: Date; sohPct: number }>;
  odometerKm: number | null;
  maintenance: MaintenanceAlertItem[];
}

export interface AlertCandidate {
  ruleCode: AlertRuleCode;
  severity: AlertSeverity;
  message: string;
  payload: Record<string, unknown>;
  channels: string[];
}

export interface AlertContextRow {
  last_position_utc: Date | string | null;
  latest_soc: number | null;
  last_drive_utc: Date | string | null;
  open_charge_start_utc: Date | string | null;
}

export interface AlertRuleRow {
  code: string;
  enabled: boolean;
  threshold: unknown;
  channels: unknown;
  updatedAt: Date;
}

export interface AlertRow {
  id: number;
  ruleCode: string;
  carId: number;
  severity: string;
  message: string;
  payload: unknown;
  triggeredAt: Date;
  acknowledgedAt: Date | null;
}
