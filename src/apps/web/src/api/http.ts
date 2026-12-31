import axios, { type AxiosError, type AxiosInstance, type AxiosRequestConfig } from 'axios';

/**
 * 前端统一请求出口（规范 §6）：所有请求必须经本实例，页面/组件/Store 不得直接使用 axios。
 * 负责响应包络解包（{ code, message, data, requestId }）与错误码映射（ApiClientError）。
 */
export interface ApiEnvelope<T> {
  code: 0;
  message: 'ok';
  data: T;
  requestId: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  requestId?: string;
}

export class ApiClientError extends Error {
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.details = details;
  }
}

export const http: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  // 远程 TeslaMate 链路（跨公网）冷查询可达 10s+；本地/同机房部署为毫秒级
  timeout: 45_000,
  headers: { Accept: 'application/json' },
});

/** 手工刷新窗口：窗口内的请求附带 x-bypass-cache: 1，服务端跳过读缓存并回填最新数据 */
let bypassCacheUntil = 0;

export function bypassCacheFor(windowMs = 3000): void {
  bypassCacheUntil = Date.now() + windowMs;
}

http.interceptors.request.use((config) => {
  if (Date.now() < bypassCacheUntil) {
    config.headers.set('x-bypass-cache', '1');
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiErrorPayload>) => {
    const payload = error.response?.data;
    if (payload && typeof payload.code === 'string') {
      const url = String(error.config?.url ?? '');
      if (payload.code === 'UNAUTHORIZED' && !url.includes('/auth/login')) {
        // 会话过期/未登录：通知入口跳转登录页（不依赖 store，避免循环依赖）
        window.dispatchEvent(new Event('ti:unauthorized'));
      }
      return Promise.reject(
        new ApiClientError(payload.code, payload.message, payload.details ?? {}),
      );
    }
    return Promise.reject(new ApiClientError('NETWORK_ERROR', error.message || '网络异常'));
  },
);

/** 发起请求并解包统一响应包络；非 code=0 视为错误 */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await http.request<ApiEnvelope<T>>(config);
  const envelope = response.data;
  if (envelope.code !== 0) {
    throw new ApiClientError(String(envelope.code), envelope.message);
  }
  return envelope.data;
}
