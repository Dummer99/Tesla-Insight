import { describe, expect, it } from 'vitest';
import { AppError } from '../../common/errors/index.js';
import { getChannelStatus, testChannel } from './channel.service.js';

describe('channel service', () => {
  it('testChannel teslamate_api reports ok and upstream error via injected client', async () => {
    const ok = await testChannel(
      { kind: 'teslamate_api', carId: 1 },
      {
        apiClient: {
          getVehicleStatus: async () => ({ state: 'online' }),
        },
      },
    );
    expect(ok).toMatchObject({ kind: 'teslamate_api', ok: true });
    expect(ok.message).toContain('TeslaMate API 连接正常');

    const failed = await testChannel(
      { kind: 'teslamate_api', carId: 1 },
      {
        apiClient: {
          getVehicleStatus: async () => {
            throw new AppError('UPSTREAM_UNAVAILABLE', 'TeslaMate API 请求超时', 502);
          },
        },
      },
    );
    expect(failed).toMatchObject({
      kind: 'teslamate_api',
      ok: false,
      message: 'TeslaMate API 请求超时',
    });
  });

  it('testChannel requires carId for teslamate_api and proxies webhook test', async () => {
    await expect(testChannel({ kind: 'teslamate_api' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
    const webhook = await testChannel(
      { kind: 'feishu' },
      {
        fetchImpl: (async () => new Response('{"code":0}', { status: 200 })) as typeof fetch,
      },
    );
    expect(webhook.kind).toBe('feishu');
    expect(typeof webhook.ok).toBe('boolean');
    expect(webhook.message.length).toBeGreaterThan(0);
  });

  it('getChannelStatus never exposes webhook paths or tokens', () => {
    const status = getChannelStatus();
    const serialized = JSON.stringify(status);
    expect(serialized).not.toContain('http');
    expect(serialized).not.toContain('token=');
    expect(status.alertJob.intervalMinutes).toBe(15);
    expect(status.webhooks.map((item) => item.kind)).toEqual(['feishu', 'wecom']);
  });
});
