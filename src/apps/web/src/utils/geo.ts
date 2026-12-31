/**
 * 地理工具（渲染层）。数据库与 API 只使用 WGS84；
 * GCJ-02 转换仅允许用于渲染/导航层（G13 由 ESLint local/no-gcj02-persist 约束本文件为唯一例外）。
 */
export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
}

export interface GeoBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export function computeGeoBounds(points: readonly GeoPoint[]): GeoBounds | null {
  if (points.length === 0) return null;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const point of points) {
    if (point.latitude < minLat) minLat = point.latitude;
    if (point.latitude > maxLat) maxLat = point.latitude;
    if (point.longitude < minLng) minLng = point.longitude;
    if (point.longitude > maxLng) maxLng = point.longitude;
  }
  return { minLat, maxLat, minLng, maxLng };
}

/**
 * 在给定边界内做等距圆柱投影（+ 纬度余弦校正，保证形状不变形）并适配到 width × height 的 viewBox。
 * 用于轨迹与事件点/热力网格共享同一边界，保证叠加对齐。
 */
export function projectWithBounds(
  points: readonly GeoPoint[],
  bounds: GeoBounds | null,
  width: number,
  height: number,
  padding = 30,
): ProjectedPoint[] {
  if (points.length === 0) return [];
  if (!bounds) return points.map(() => ({ x: width / 2, y: height / 2 }));

  const avgLatRad = (((bounds.minLat + bounds.maxLat) / 2) * Math.PI) / 180;
  const cosLat = Math.max(0.1, Math.cos(avgLatRad));
  const minX = bounds.minLng * cosLat;
  const maxX = bounds.maxLng * cosLat;
  const minY = -bounds.maxLat;
  const maxY = -bounds.minLat;

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const innerW = Math.max(1, width - padding * 2);
  const innerH = Math.max(1, height - padding * 2);
  const scale = Math.min(
    spanX > 0 ? innerW / spanX : Infinity,
    spanY > 0 ? innerH / spanY : Infinity,
  );

  if (!Number.isFinite(scale)) {
    // 单点或全部重合：居中显示
    return points.map(() => ({ x: width / 2, y: height / 2 }));
  }

  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;
  return points.map((point) => ({
    x: offsetX + (point.longitude * cosLat - minX) * scale,
    y: offsetY + (-point.latitude - minY) * scale,
  }));
}

/** 将 WGS84 轨迹适配到 width × height 的 viewBox（居中留白 padding） */
export function projectTrack(
  points: readonly GeoPoint[],
  width: number,
  height: number,
  padding = 30,
): ProjectedPoint[] {
  return projectWithBounds(points, computeGeoBounds(points), width, height, padding);
}

const GCJ_A = 6378245.0;
const GCJ_EE = 0.006693421622965943;

function outOfChina(latitude: number, longitude: number): boolean {
  return longitude < 72.004 || longitude > 137.8347 || latitude < 0.8293 || latitude > 55.8271;
}

function transformLat(x: number, y: number): number {
  let ret = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  ret += ((20 * Math.sin(y * Math.PI) + 40 * Math.sin((y / 3) * Math.PI)) * 2) / 3;
  ret += ((160 * Math.sin((y / 12) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30)) * 2) / 3;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2) / 3;
  ret += ((20 * Math.sin(x * Math.PI) + 40 * Math.sin((x / 3) * Math.PI)) * 2) / 3;
  ret += ((150 * Math.sin((x / 12) * Math.PI) + 300 * Math.sin((x / 30) * Math.PI)) * 2) / 3;
  return ret;
}

/** WGS84 → GCJ-02（仅渲染/导航跳转使用；结果禁止落库或回传 API） */
export function wgs84ToGcj02(point: GeoPoint): GeoPoint {
  const { latitude, longitude } = point;
  if (outOfChina(latitude, longitude)) return { latitude, longitude };
  let dLat = transformLat(longitude - 105, latitude - 35);
  let dLng = transformLng(longitude - 105, latitude - 35);
  const radLat = (latitude / 180) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - GCJ_EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180) / (((GCJ_A * (1 - GCJ_EE)) / (magic * sqrtMagic)) * Math.PI);
  dLng = (dLng * 180) / ((GCJ_A / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return { latitude: latitude + dLat, longitude: longitude + dLng };
}

/** 将 WGS84 坐标转换为高德/腾讯地图使用的 GCJ-02 坐标（仅用于渲染/导航链接，禁止落库或回传 API） */
export function toAmapCoordinates(point: GeoPoint): GeoPoint {
  return wgs84ToGcj02(point);
}
