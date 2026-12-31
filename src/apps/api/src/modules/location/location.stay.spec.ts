import { describe, expect, it } from 'vitest';
import { clusterStayPoints, matchStayGeofence, type StayAddressInput } from './location.stay.js';

function addr(
  partial: Partial<StayAddressInput> &
    Pick<StayAddressInput, 'addressId' | 'latitude' | 'longitude'>,
): StayAddressInput {
  return {
    visits: 1,
    dwellSec: 3600,
    label: `地址${partial.addressId}`,
    city: '示例市',
    county: '高新区',
    ...partial,
  };
}

describe('clusterStayPoints', () => {
  it('merges nearby addresses into one cluster and keeps far ones separate', () => {
    const addresses = [
      addr({ addressId: 1, latitude: 34.2536, longitude: 120.1652, visits: 3, dwellSec: 7200 }),
      // 约 60 m 外 → 与 1 合并
      addr({ addressId: 2, latitude: 34.2541, longitude: 120.1656, visits: 1, dwellSec: 1800 }),
      // 约 10 km 外 → 独立簇
      addr({ addressId: 3, latitude: 34.335, longitude: 109.047, visits: 2, dwellSec: 3600 }),
    ];
    const clusters = clusterStayPoints(addresses, []);
    expect(clusters).toHaveLength(2);
    const home = clusters[0];
    expect(home?.addressIds).toEqual([1, 2]);
    expect(home?.visits).toBe(4);
    expect(home?.dwellSec).toBe(9000);
    expect(home?.addressCount).toBe(2);
    expect(home?.label).toBe('地址1');
    expect(home?.isNamed).toBe(false);
    expect(home?.latitude).toBeCloseTo((34.2536 * 3 + 34.2541) / 4, 5);
    const other = clusters[1];
    expect(other?.addressIds).toEqual([3]);
    expect(other?.visits).toBe(2);
  });

  it('filters clusters below minVisits and respects limit', () => {
    const addresses = [
      addr({ addressId: 1, latitude: 34.25, longitude: 120.16, visits: 1 }),
      addr({ addressId: 2, latitude: 34.4, longitude: 108.9, visits: 5 }),
      addr({ addressId: 3, latitude: 34.5, longitude: 109.0, visits: 3 }),
    ];
    const clusters = clusterStayPoints(addresses, [], { minVisits: 2, limit: 1 });
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.addressIds).toEqual([2]);
  });

  it('reuses app geofence name when centroid falls inside a geofence', () => {
    const addresses = [
      addr({
        addressId: 7,
        latitude: 34.253648,
        longitude: 120.165182,
        visits: 4,
        label: '示例东街',
      }),
    ];
    const geofences = [
      { id: 1, name: '家充', latitude: 34.253648, longitude: 120.165182, radiusM: 300 },
      { id: 2, name: '家附近', latitude: 34.2537, longitude: 120.1653, radiusM: 120 },
    ];
    const clusters = clusterStayPoints(addresses, geofences);
    expect(clusters[0]).toMatchObject({
      name: '家附近',
      geofenceId: 2,
      geofenceName: '家附近',
      isNamed: true,
      radiusM: 120,
    });
    // 主地址标签保持地址字典原值
    expect(clusters[0]?.label).toBe('示例东街');
  });
});

describe('matchStayGeofence', () => {
  it('returns null outside radius and picks smallest radius inside', () => {
    const geofences = [
      { id: 1, name: '大圈', latitude: 34.25, longitude: 120.16, radiusM: 500 },
      { id: 2, name: '小圈', latitude: 34.2501, longitude: 120.1601, radiusM: 100 },
    ];
    expect(matchStayGeofence(34.4, 108.9, geofences)).toBeNull();
    expect(matchStayGeofence(34.25005, 120.16005, geofences)?.id).toBe(2);
  });
});
