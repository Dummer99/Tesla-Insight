import type { MapConfigResponse } from '@tesla-insight/shared';
import { request } from './http';

/** 地图配置（高德 JS API Key 来自后端环境变量；未配置时仅使用离线示意底图，ADR-0011） */
export function getMapConfig(): Promise<MapConfigResponse> {
  return request<MapConfigResponse>({ method: 'GET', url: '/settings/map-config' });
}
