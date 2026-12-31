import type { MapConfigResponse } from '@tesla-insight/shared';
import { toAmapCoordinates, type GeoPoint } from '../utils/geo';

/**
 * 高德地图 JS API 2.0 按需加载（ADR-0011）。
 * - 仅在用户切换到「高德地图」且后端已配置 AMAP_WEB_KEY 时加载脚本；
 * - 所有坐标在进入底图前经 toAmapCoordinates 转换（仅渲染层，禁止回写）；
 * - 不引入第三方 npm 依赖，使用最小化类型声明。
 */

export interface AmapOverlay {
  setMap(map: AmapMapInstance | null): void;
}

export interface AmapMapInstance {
  destroy(): void;
  add(overlays: AmapOverlay | AmapOverlay[]): void;
  remove(overlays: AmapOverlay | AmapOverlay[]): void;
  setFitView(overlays?: AmapOverlay[]): void;
}

export interface AmapPolyline extends AmapOverlay {
  setPath?(path: Array<[number, number]>): void;
}

export interface AmapCircleMarker extends AmapOverlay {
  setCenter?(center: [number, number]): void;
}

export interface AmapNamespace {
  Map: new (
    container: HTMLElement,
    options: {
      zoom?: number;
      center?: [number, number];
      viewMode?: '2D' | '3D';
      mapStyle?: string;
      resizeEnable?: boolean;
    },
  ) => AmapMapInstance;
  Polyline: new (options: {
    path: Array<[number, number]>;
    strokeColor?: string;
    strokeWeight?: number;
    strokeOpacity?: number;
    lineJoin?: string;
    lineCap?: string;
    zIndex?: number;
  }) => AmapPolyline;
  CircleMarker: new (options: {
    center: [number, number];
    radius: number;
    strokeColor?: string;
    strokeWeight?: number;
    strokeOpacity?: number;
    fillColor?: string;
    fillOpacity?: number;
    zIndex?: number;
    bubble?: boolean;
  }) => AmapCircleMarker;
}

declare global {
  interface Window {
    AMap?: AmapNamespace;
    _AMapSecurityConfig?: { securityJsCode?: string };
  }
}

let scriptPromise: Promise<void> | null = null;

/** 按需加载高德 JS API 2.0 脚本（单例；失败后可重试） */
export function loadAmapScript(config: MapConfigResponse): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('当前环境不支持地图'));
  if (window.AMap) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  const key = config.amapKey;
  if (!key) return Promise.reject(new Error('未配置高德地图 Key（AMAP_WEB_KEY）'));
  if (config.securityCode) {
    window._AMapSecurityConfig = { securityJsCode: config.securityCode };
  }
  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = (message: string): void => {
      scriptPromise = null;
      clearTimeout(timer);
      script.remove();
      reject(new Error(message));
    };
    // 网络被代理/防火墙挂起时避免一直停在「正在加载高德地图…」
    const timer = window.setTimeout(
      () => fail('高德地图脚本加载超时（请检查网络或代理是否拦截高德域名）'),
      12_000,
    );
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}`;
    script.async = true;
    script.onload = () => {
      if (window.AMap) {
        clearTimeout(timer);
        resolve();
      } else {
        fail('高德地图脚本加载失败');
      }
    };
    script.onerror = () => fail('高德地图脚本加载失败（请检查网络或 Key 域名白名单）');
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/** 读取主题 CSS 变量，用于让底图叠加层跟随深浅主题 */
export function cssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/** WGS84 点列 → 高德 [lng, lat] 坐标列（GCJ-02 仅渲染层） */
export function wgsToGcjPath(points: ReadonlyArray<GeoPoint>): Array<[number, number]> {
  return points.map((point) => {
    const converted = toAmapCoordinates(point);
    return [converted.longitude, converted.latitude];
  });
}

export function wgsToGcjLngLat(point: GeoPoint): [number, number] {
  const converted = toAmapCoordinates(point);
  return [converted.longitude, converted.latitude];
}
