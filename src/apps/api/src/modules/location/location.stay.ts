import { haversineMeters, roundTo } from '../../common/utils/index.js';

/**
 * 停留点聚类（纯函数，ADR-0011）：
 * 以行程终点地址为停留候选（到访次数 + 停留时长），按坐标半径做连通分量聚类（并查集），
 * 质心加权到访次数；命中 app.charging_geofences 时复用围栏名称作为展示名。
 */

export const STAY_CLUSTER_RADIUS_M = 180;
export const STAY_MIN_VISITS = 2;
const STAY_DEFAULT_LIMIT = 12;
const MIN_SUGGESTED_RADIUS_M = 120;
const MAX_SUGGESTED_RADIUS_M = 1000;

export interface StayAddressInput {
  addressId: number;
  visits: number;
  dwellSec: number;
  label: string;
  latitude: number;
  longitude: number;
  city: string | null;
  county: string | null;
}

export interface StayGeofenceInput {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number;
}

export interface StayClusterResult {
  id: string;
  label: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  visits: number;
  dwellSec: number;
  addressIds: number[];
  addressCount: number;
  city: string | null;
  county: string | null;
  geofenceId: number | null;
  geofenceName: string | null;
  isNamed: boolean;
}

export interface ClusterStayOptions {
  radiusM?: number;
  minVisits?: number;
  limit?: number;
}

/** 质心命中的围栏：距离 ≤ 围栏半径，多个命中取半径最小者（并列取 id 最小者） */
export function matchStayGeofence(
  latitude: number,
  longitude: number,
  geofences: readonly StayGeofenceInput[],
): StayGeofenceInput | null {
  let matched: StayGeofenceInput | null = null;
  for (const geofence of geofences) {
    const distance = haversineMeters(latitude, longitude, geofence.latitude, geofence.longitude);
    if (distance > geofence.radiusM) continue;
    if (
      matched === null ||
      geofence.radiusM < matched.radiusM ||
      (geofence.radiusM === matched.radiusM && geofence.id < matched.id)
    ) {
      matched = geofence;
    }
  }
  return matched;
}

export function clusterStayPoints(
  addresses: readonly StayAddressInput[],
  geofences: readonly StayGeofenceInput[],
  options: ClusterStayOptions = {},
): StayClusterResult[] {
  const radiusM = options.radiusM ?? STAY_CLUSTER_RADIUS_M;
  const minVisits = options.minVisits ?? STAY_MIN_VISITS;
  const limit = options.limit ?? STAY_DEFAULT_LIMIT;

  const nodes = addresses.filter(
    (address) =>
      Number.isFinite(address.latitude) && Number.isFinite(address.longitude) && address.visits > 0,
  );
  const parent = nodes.map((_, index) => index);
  const find = (start: number): number => {
    let current = start;
    while (parent[current] !== current) {
      const next = parent[current] as number;
      parent[current] = parent[next] as number;
      current = parent[current] as number;
    }
    return current;
  };
  const union = (a: number, b: number): void => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parent[rootB] = rootA;
  };

  for (let i = 0; i < nodes.length; i += 1) {
    const a = nodes[i];
    if (!a) continue;
    for (let j = i + 1; j < nodes.length; j += 1) {
      const b = nodes[j];
      if (!b) continue;
      if (haversineMeters(a.latitude, a.longitude, b.latitude, b.longitude) <= radiusM) {
        union(i, j);
      }
    }
  }

  const groups = new Map<number, StayAddressInput[]>();
  nodes.forEach((node, index) => {
    const root = find(index);
    const list = groups.get(root);
    if (list) list.push(node);
    else groups.set(root, [node]);
  });

  const clusters: StayClusterResult[] = [];
  for (const members of groups.values()) {
    const visits = members.reduce((sum, member) => sum + member.visits, 0);
    if (visits < minVisits) continue;
    const dwellSec = members.reduce((sum, member) => sum + member.dwellSec, 0);
    const latitude =
      members.reduce((sum, member) => sum + member.latitude * member.visits, 0) / visits;
    const longitude =
      members.reduce((sum, member) => sum + member.longitude * member.visits, 0) / visits;
    const primary = [...members].sort(
      (a, b) => b.visits - a.visits || a.addressId - b.addressId,
    )[0];
    if (!primary) continue;

    let spanM = 0;
    for (const member of members) {
      spanM = Math.max(
        spanM,
        haversineMeters(latitude, longitude, member.latitude, member.longitude),
      );
    }
    const matched = matchStayGeofence(latitude, longitude, geofences);
    const suggestedRadius =
      matched?.radiusM ??
      Math.min(
        MAX_SUGGESTED_RADIUS_M,
        Math.max(MIN_SUGGESTED_RADIUS_M, Math.ceil((spanM + 60) / 10) * 10),
      );

    clusters.push({
      id: `stay-${primary.addressId}`,
      label: primary.label,
      name: matched?.name ?? primary.label,
      latitude: roundTo(latitude, 6),
      longitude: roundTo(longitude, 6),
      radiusM: suggestedRadius,
      visits,
      dwellSec: roundTo(dwellSec, 0),
      addressIds: members.map((member) => member.addressId).sort((a, b) => a - b),
      addressCount: members.length,
      city: primary.city,
      county: primary.county,
      geofenceId: matched?.id ?? null,
      geofenceName: matched?.name ?? null,
      isNamed: matched !== null,
    });
  }

  return clusters
    .sort(
      (a, b) => b.visits - a.visits || b.dwellSec - a.dwellSec || a.label.localeCompare(b.label),
    )
    .slice(0, limit);
}
