import { getConfig } from '../../config/env.js';
import { logger } from '../logger/index.js';

/**
 * 推送通知基础设施（P2）：飞书 / 企业微信群机器人 Webhook。
 * 未配置 webhook 时为空操作（仅应用内 alerts 表记录）；发送失败只记日志，不抛出，避免影响告警落库。
 */
export type WebhookKind = 'feishu' | 'wecom';

export interface WebhookTarget {
  url: string;
  kind: WebhookKind;
}

export interface AlertNotification {
  ruleCode: string;
  severity: string;
  message: string;
  carId: number;
  triggeredAt: string;
}

const WEBHOOK_TIMEOUT_MS = 5_000;

export function getWebhookTargets(): WebhookTarget[] {
  const config = getConfig();
  const targets: WebhookTarget[] = [];
  if (config.FEISHU_WEBHOOK_URL) targets.push({ url: config.FEISHU_WEBHOOK_URL, kind: 'feishu' });
  if (config.WECOM_WEBHOOK_URL) targets.push({ url: config.WECOM_WEBHOOK_URL, kind: 'wecom' });
  return targets;
}

export function buildAlertText(alert: AlertNotification): string {
  return `[Tesla Insight] [${alert.severity.toUpperCase()}] ${alert.message}（车辆 #${alert.carId} · ${alert.triggeredAt}）`;
}

export function buildWebhookPayload(kind: WebhookKind, text: string): Record<string, unknown> {
  return kind === 'feishu'
    ? { msg_type: 'text', content: { text } }
    : { msgtype: 'text', text: { content: text } };
}

export interface NotifyResult {
  sent: number;
  failed: number;
}

/** 按告警规则配置的通道筛选已配置的 Webhook 目标（避免规则仅开启飞书却同时推送到企微） */
export function selectWebhookTargets(
  channels: readonly string[],
  targets: readonly WebhookTarget[] = getWebhookTargets(),
): WebhookTarget[] {
  return targets.filter((target) => channels.includes(target.kind));
}

export interface WebhookTestResult {
  ok: boolean;
  status: number | null;
  latencyMs: number;
  message: string;
}

/** 通道联调：向已配置的 Webhook 发送一条真实测试消息；不暴露 URL 路径 */
export async function sendWebhookTest(
  kind: WebhookKind,
  targets: readonly WebhookTarget[] = getWebhookTargets(),
  fetchImpl: typeof fetch = fetch,
): Promise<WebhookTestResult> {
  const target = targets.find((item) => item.kind === kind);
  if (!target) {
    const envName = kind === 'feishu' ? 'FEISHU_WEBHOOK_URL' : 'WECOM_WEBHOOK_URL';
    return { ok: false, status: null, latencyMs: 0, message: `${envName} 未配置` };
  }
  const startedAt = Date.now();
  const text = '[Tesla Insight] 通道联调测试消息：Webhook 推送正常。';
  try {
    const response = await fetchImpl(target.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildWebhookPayload(kind, text)),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    const latencyMs = Date.now() - startedAt;
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        latencyMs,
        message: `Webhook 返回 HTTP ${response.status}`,
      };
    }
    let businessOk = true;
    try {
      const body = (await response.json()) as Record<string, unknown>;
      const code = body.code ?? body.errcode ?? body.StatusCode;
      if (typeof code === 'number' && code !== 0) businessOk = false;
    } catch {
      // 非 JSON 响应（如 204）视为成功
    }
    return {
      ok: businessOk,
      status: response.status,
      latencyMs,
      message: businessOk ? '测试消息已发送' : 'Webhook 返回业务错误码',
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const isTimeout =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return {
      ok: false,
      status: null,
      latencyMs,
      message: isTimeout ? 'Webhook 请求超时' : 'Webhook 不可达',
    };
  }
}

export async function notifyAlert(
  alert: AlertNotification,
  targets: readonly WebhookTarget[] = getWebhookTargets(),
  fetchImpl: typeof fetch = fetch,
): Promise<NotifyResult> {
  if (targets.length === 0) return { sent: 0, failed: 0 };
  const text = buildAlertText(alert);
  let sent = 0;
  let failed = 0;
  for (const target of targets) {
    try {
      const response = await fetchImpl(target.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildWebhookPayload(target.kind, text)),
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      });
      if (response.ok) sent += 1;
      else {
        failed += 1;
        logger.warn({ kind: target.kind, status: response.status }, 'alert webhook non-2xx');
      }
    } catch (error) {
      failed += 1;
      logger.warn({ err: error, kind: target.kind }, 'alert webhook failed');
    }
  }
  return { sent, failed };
}
