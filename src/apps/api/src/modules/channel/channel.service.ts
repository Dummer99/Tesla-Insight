import {
  ERROR_CODES,
  type ChannelStatusResponse,
  type ChannelTestRequest,
  type ChannelTestResponse,
  type ChannelKind,
} from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import { getConfig } from '../../config/env.js';
import { sendWebhookTest } from '../../infra/notifier/index.js';
import {
  createTeslaMateApiClient,
  type TeslaMateApiClient,
} from '../../infra/teslamate-api/index.js';

/**
 * 通道联调（ADR-0014）：只读诊断 + 真实探测。
 * 状态接口只暴露主机名与是否配置，绝不返回 Webhook URL 路径 / Token 明文。
 */

const ALERT_JOB_INTERVAL_MINUTES = 15;

function maskHost(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

export function getChannelStatus(): ChannelStatusResponse {
  const config = getConfig();
  const notificationChannels: Array<'feishu' | 'wecom'> = [];
  if (config.FEISHU_WEBHOOK_URL) notificationChannels.push('feishu');
  if (config.WECOM_WEBHOOK_URL) notificationChannels.push('wecom');
  return {
    teslamateApi: {
      configured: Boolean(config.TESLAMATE_API_URL),
      host: maskHost(config.TESLAMATE_API_URL),
      tokenConfigured: Boolean(config.TESLAMATE_API_TOKEN),
      featureRemoteCommand: config.FEATURE_REMOTE_COMMAND,
    },
    webhooks: [
      {
        kind: 'feishu',
        configured: Boolean(config.FEISHU_WEBHOOK_URL),
        host: maskHost(config.FEISHU_WEBHOOK_URL),
      },
      {
        kind: 'wecom',
        configured: Boolean(config.WECOM_WEBHOOK_URL),
        host: maskHost(config.WECOM_WEBHOOK_URL),
      },
    ],
    alertJob: { intervalMinutes: ALERT_JOB_INTERVAL_MINUTES, notificationChannels },
  };
}

export interface ChannelTestDeps {
  apiClient?: Pick<TeslaMateApiClient, 'getVehicleStatus'>;
  fetchImpl?: typeof fetch;
}

export async function testChannel(
  body: ChannelTestRequest,
  deps: ChannelTestDeps = {},
): Promise<ChannelTestResponse> {
  const startedAt = Date.now();
  if (body.kind === 'teslamate_api') {
    const carId = body.carId;
    if (carId === undefined) {
      throw new AppError(ERROR_CODES.VALIDATION_ERROR, '测试 TeslaMate API 需要提供 carId', 400);
    }
    try {
      const client = deps.apiClient ?? createTeslaMateApiClient();
      await client.getVehicleStatus(carId);
      return {
        kind: 'teslamate_api',
        ok: true,
        latencyMs: Date.now() - startedAt,
        message: 'TeslaMate API 连接正常（已读取车辆实时状态）',
      };
    } catch (error) {
      const message = error instanceof AppError ? error.message : 'TeslaMate API 请求失败';
      return { kind: 'teslamate_api', ok: false, latencyMs: Date.now() - startedAt, message };
    }
  }
  const kind: ChannelKind = body.kind;
  const result = await sendWebhookTest(kind, undefined, deps.fetchImpl);
  return { kind, ok: result.ok, latencyMs: result.latencyMs, message: result.message };
}
