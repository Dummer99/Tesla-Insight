import { describe, expect, it } from 'vitest';
import {
  buildAlertText,
  buildWebhookPayload,
  notifyAlert,
  type AlertNotification,
  type WebhookTarget,
} from './webhook.js';

const alert: AlertNotification = {
  ruleCode: 'LOW_BATTERY',
  severity: 'warn',
  message: '电量 15% 低于 20%，且未在充电',
  carId: 1,
  triggeredAt: '2026-12-30T10:00:00.000Z',
};

describe('webhook payload builders', () => {
  it('builds feishu and wecom text payloads', () => {
    expect(buildWebhookPayload('feishu', 'hello')).toEqual({
      msg_type: 'text',
      content: { text: 'hello' },
    });
    expect(buildWebhookPayload('wecom', 'hello')).toEqual({
      msgtype: 'text',
      text: { content: 'hello' },
    });
  });

  it('formats alert text with severity, message and car id', () => {
    const text = buildAlertText(alert);
    expect(text).toContain('[Tesla Insight] [WARN]');
    expect(text).toContain('电量 15%');
    expect(text).toContain('#1');
  });
});

describe('notifyAlert', () => {
  it('is a no-op when no targets configured', async () => {
    let called = 0;
    const result = await notifyAlert(alert, [], (async () => {
      called += 1;
      return new Response('{}');
    }) as typeof fetch);
    expect(result).toEqual({ sent: 0, failed: 0 });
    expect(called).toBe(0);
  });

  it('sends to all targets and tolerates individual failures', async () => {
    const targets: WebhookTarget[] = [
      { url: 'https://feishu.example/hook', kind: 'feishu' },
      { url: 'https://wecom.example/hook', kind: 'wecom' },
    ];
    const seen: string[] = [];
    const fetchImpl = (async (input: Parameters<typeof fetch>[0]) => {
      const url = String(input);
      seen.push(url);
      if (url.includes('wecom')) throw new Error('network down');
      return new Response('{"ok":true}', { status: 200 });
    }) as typeof fetch;

    const result = await notifyAlert(alert, targets, fetchImpl);
    expect(result).toEqual({ sent: 1, failed: 1 });
    expect(seen).toHaveLength(2);
  });
});

describe('webhook channel selection & connectivity test', () => {
  const targets: WebhookTarget[] = [
    { url: 'https://feishu.example/hook/secret-path', kind: 'feishu' },
    { url: 'https://wecom.example/hook/secret-key', kind: 'wecom' },
  ];

  it('selectWebhookTargets only keeps kinds enabled by the rule channels', async () => {
    const { selectWebhookTargets } = await import('./webhook.js');
    expect(selectWebhookTargets(['feishu'], targets)).toEqual([targets[0]]);
    expect(selectWebhookTargets(['wecom'], targets)).toEqual([targets[1]]);
    expect(selectWebhookTargets(['in_app'], targets)).toEqual([]);
    expect(selectWebhookTargets(['feishu', 'wecom'], targets)).toHaveLength(2);
    expect(selectWebhookTargets(['feishu'], [])).toEqual([]);
  });

  it('sendWebhookTest posts a test message and reports ok / HTTP error / missing config', async () => {
    const { sendWebhookTest } = await import('./webhook.js');
    const seen: string[] = [];
    const okFetch = (async (
      input: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1],
    ) => {
      seen.push(String(input));
      const body = JSON.parse(String(init?.body)) as { msg_type?: string };
      expect(body.msg_type).toBe('text');
      return new Response('{"code":0}', { status: 200 });
    }) as typeof fetch;
    const ok = await sendWebhookTest('feishu', targets, okFetch);
    expect(ok.ok).toBe(true);
    expect(ok.message).toBe('测试消息已发送');
    expect(seen).toEqual(['https://feishu.example/hook/secret-path']);

    const businessError = (async () =>
      new Response('{"errcode":93000}', { status: 200 })) as typeof fetch;
    const bad = await sendWebhookTest('wecom', targets, businessError);
    expect(bad.ok).toBe(false);
    expect(bad.message).toBe('Webhook 返回业务错误码');

    const httpError = (async () => new Response('nope', { status: 500 })) as typeof fetch;
    const failed = await sendWebhookTest('feishu', targets, httpError);
    expect(failed).toMatchObject({ ok: false, status: 500, message: 'Webhook 返回 HTTP 500' });

    const missing = await sendWebhookTest('feishu', [], okFetch);
    expect(missing).toMatchObject({ ok: false, message: 'FEISHU_WEBHOOK_URL 未配置' });
  });
});
