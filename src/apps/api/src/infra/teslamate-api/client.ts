import { ERROR_CODES } from '@tesla-insight/shared';
import { AppError } from '../../common/errors/index.js';
import { getConfig } from '../../config/env.js';

/**
 * TeslaMate HTTP API 客户端（实时状态与远程命令的唯一通道，规范 §2.2 / §5.8）。
 * - 实时层只走本客户端，不查库模拟实时；
 * - 任何网络失败 / 非 2xx 一律映射为 UPSTREAM_UNAVAILABLE（502）；
 * - 本层不做业务缓存（缓存由 infra/cache 统一负责）。
 */
export interface TeslaMateApiClientOptions {
  baseUrl: string;
  token?: string;
  /** 状态查询超时（毫秒），默认 10s */
  timeoutMs?: number;
  /** 远程命令超时（毫秒），默认 30s（规范 §5.10） */
  commandTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/** 车辆状态原始响应（字段由 TeslaMate API 定义；模块层再收敛为领域类型） */
export type VehicleStatusPayload = Record<string, unknown>;

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  timeoutMs?: number;
}

const DEFAULT_COMMAND_TIMEOUT_MS = 30_000;

export class TeslaMateApiClient {
  private readonly baseUrl: string;
  private readonly token?: string;
  private readonly timeoutMs: number;
  private readonly commandTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: TeslaMateApiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.token = options.token;
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.commandTimeoutMs = options.commandTimeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  /** 车辆实时状态（TeslaMate API: GET /api/v1/cars/{id}/status） */
  async getVehicleStatus(carId: number): Promise<VehicleStatusPayload> {
    return this.request<VehicleStatusPayload>(`/api/v1/cars/${carId}/status`);
  }

  /**
   * 远程命令（TeslaMate API: POST /api/v1/cars/{id}/command/{command}）。
   * 命令白名单与二次确认/审计由 command 模块负责；本层仅做 HTTP 传输与错误映射，超时 30s。
   */
  async sendCommand(
    carId: number,
    command: string,
    params: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>(`/api/v1/cars/${carId}/command/${command}`, {
      method: 'POST',
      body: params,
      timeoutMs: this.commandTimeoutMs,
    });
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const method = options.method ?? 'GET';
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: AbortSignal.timeout(options.timeoutMs ?? this.timeoutMs),
      });
    } catch (error) {
      const isTimeout =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      throw new AppError(
        ERROR_CODES.UPSTREAM_UNAVAILABLE,
        isTimeout ? 'TeslaMate API 请求超时' : 'TeslaMate API 不可达',
        502,
        { path, reason: isTimeout ? 'timeout' : 'network' },
      );
    }

    if (!response.ok) {
      throw new AppError(ERROR_CODES.UPSTREAM_UNAVAILABLE, 'TeslaMate API 返回错误', 502, {
        path,
        status: response.status,
      });
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new AppError(ERROR_CODES.UPSTREAM_UNAVAILABLE, 'TeslaMate API 响应不是合法 JSON', 502, {
        path,
      });
    }
  }
}

/** 按环境配置构建客户端；缺少 TESLAMATE_API_URL 时抛错，由调用方决定降级 */
export function createTeslaMateApiClient(
  overrides: Partial<TeslaMateApiClientOptions> = {},
): TeslaMateApiClient {
  const config = getConfig();
  const baseUrl = overrides.baseUrl ?? config.TESLAMATE_API_URL;
  if (!baseUrl) {
    throw new AppError(ERROR_CODES.UPSTREAM_UNAVAILABLE, 'TESLAMATE_API_URL 未配置', 502);
  }
  return new TeslaMateApiClient({
    baseUrl,
    token: overrides.token ?? config.TESLAMATE_API_TOKEN,
    timeoutMs: overrides.timeoutMs,
    commandTimeoutMs: overrides.commandTimeoutMs,
    fetchImpl: overrides.fetchImpl,
  });
}
