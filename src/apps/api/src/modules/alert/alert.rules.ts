import { roundTo } from '../../common/utils/index.js';
import type { AlertCandidate, AlertContext, ResolvedAlertRule } from './alert.types.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function thresholdOf(rule: ResolvedAlertRule, key: string, fallback: number): number {
  const value = rule.threshold[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * 告警规则评估（纯函数，便于单测）：输入评估上下文与已解析规则，输出触发的告警候选。
 * 规则口径：
 * - LOW_BATTERY：最近采样 SOC < socPct 且当前无未闭环充电过程；
 * - CHARGING_INCOMPLETE：存在 end_date 为空的充电过程且已持续超过 hours；
 * - LONG_PARKED：距最近一次行程开始超过 days 天（无行程记录时不触发）；
 * - SOH_DROP：相邻两个满充样本 SOH 下降超过 dropPct 个百分点（同一周期内首末样本均参与，按时间序取最后 2 个）；
 * - MAINTENANCE_DUE：maintenance 类型记录，距 dueAt ≤ leadDays 天或到期里程 − 当前里程 ≤ leadKm；
 * - INSURANCE_EXPIRY / INSPECTION_EXPIRY：对应类型记录 dueAt 距今 ≤ leadDays 天；已过期或 ≤ 7 天为 warn，否则 info。
 */
export function evaluateAlertRules(
  context: AlertContext,
  rules: readonly ResolvedAlertRule[],
): AlertCandidate[] {
  const candidates: AlertCandidate[] = [];
  const nowMs = context.now.getTime();

  for (const rule of rules) {
    if (!rule.enabled) continue;

    switch (rule.code) {
      case 'LOW_BATTERY': {
        const threshold = thresholdOf(rule, 'socPct', 20);
        const soc = context.latestSoc;
        if (soc !== null && context.openChargeStart === null && soc < threshold) {
          candidates.push({
            ruleCode: rule.code,
            severity: 'warn',
            message: `电量 ${soc}% 低于 ${threshold}%，且未在充电`,
            payload: { socPct: soc, thresholdPct: threshold },
            channels: rule.channels,
          });
        }
        break;
      }
      case 'CHARGING_INCOMPLETE': {
        const hours = thresholdOf(rule, 'hours', 6);
        const startedAt = context.openChargeStart;
        if (startedAt && nowMs - startedAt.getTime() > hours * HOUR_MS) {
          const elapsedHours = roundTo((nowMs - startedAt.getTime()) / HOUR_MS, 1);
          candidates.push({
            ruleCode: rule.code,
            severity: 'warn',
            message: `充电记录未闭环已超过 ${hours} 小时（已持续 ${elapsedHours} 小时）`,
            payload: { startedAt: startedAt.toISOString(), elapsedHours, thresholdHours: hours },
            channels: rule.channels,
          });
        }
        break;
      }
      case 'LONG_PARKED': {
        const days = thresholdOf(rule, 'days', 7);
        const lastDriveAt = context.lastDriveAt;
        if (lastDriveAt && nowMs - lastDriveAt.getTime() > days * DAY_MS) {
          const parkedDays = roundTo((nowMs - lastDriveAt.getTime()) / DAY_MS, 1);
          candidates.push({
            ruleCode: rule.code,
            severity: 'info',
            message: `已连续 ${parkedDays} 天没有行程记录`,
            payload: { lastDriveAt: lastDriveAt.toISOString(), parkedDays, thresholdDays: days },
            channels: rule.channels,
          });
        }
        break;
      }
      case 'SOH_DROP': {
        const dropPct = thresholdOf(rule, 'dropPct', 1);
        const series = [...context.sohSeries].sort(
          (a, b) => a.capturedAt.getTime() - b.capturedAt.getTime(),
        );
        const latest = series[series.length - 1];
        const previous = series[series.length - 2];
        if (latest && previous) {
          const drop = roundTo(previous.sohPct - latest.sohPct, 1);
          if (drop > dropPct) {
            candidates.push({
              ruleCode: rule.code,
              severity: 'warn',
              message: `SOH 环比下降 ${drop} 个百分点（${previous.sohPct}% → ${latest.sohPct}%）`,
              payload: {
                fromPct: previous.sohPct,
                toPct: latest.sohPct,
                dropPct: drop,
                capturedAt: latest.capturedAt.toISOString(),
              },
              channels: rule.channels,
            });
          }
        }
        break;
      }
      case 'MAINTENANCE_DUE': {
        const leadDays = thresholdOf(rule, 'leadDays', 7);
        const leadKm = thresholdOf(rule, 'leadKm', 500);
        for (const record of context.maintenance) {
          if (record.type !== 'maintenance') continue;
          const byDate =
            record.dueAt !== null && record.dueAt.getTime() - nowMs <= leadDays * DAY_MS;
          const byOdometer =
            record.dueOdometerKm !== null &&
            context.odometerKm !== null &&
            record.dueOdometerKm - context.odometerKm <= leadKm;
          if (!byDate && !byOdometer) continue;
          candidates.push({
            ruleCode: rule.code,
            severity: 'warn',
            message: `保养到期：${record.title}`,
            payload: {
              recordId: record.id,
              title: record.title,
              dueAt: record.dueAt?.toISOString() ?? null,
              dueOdometerKm: record.dueOdometerKm,
              odometerKm: context.odometerKm,
            },
            channels: rule.channels,
          });
        }
        break;
      }
      case 'INSURANCE_EXPIRY':
      case 'INSPECTION_EXPIRY': {
        const type = rule.code === 'INSURANCE_EXPIRY' ? 'insurance' : 'inspection';
        const label = rule.code === 'INSURANCE_EXPIRY' ? '保险' : '年检';
        const leadDays = thresholdOf(rule, 'leadDays', 30);
        for (const record of context.maintenance) {
          if (record.type !== type || record.dueAt === null) continue;
          const remainingDays = Math.ceil((record.dueAt.getTime() - nowMs) / DAY_MS);
          if (remainingDays > leadDays) continue;
          const overdue = remainingDays < 0;
          candidates.push({
            ruleCode: rule.code,
            severity: overdue || remainingDays <= 7 ? 'warn' : 'info',
            message: overdue
              ? `${label}已过期 ${-remainingDays} 天：${record.title}`
              : `${label}将在 ${remainingDays} 天后到期：${record.title}`,
            payload: {
              recordId: record.id,
              title: record.title,
              dueAt: record.dueAt.toISOString(),
              remainingDays,
            },
            channels: rule.channels,
          });
        }
        break;
      }
      default:
        break;
    }
  }

  return candidates;
}
