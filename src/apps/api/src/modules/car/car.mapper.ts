import type { CarSummary, LatestPosition } from '@tesla-insight/shared';
import { toIsoOrNull, toNumberOrNull } from '../../common/utils/index.js';
import type { CarRow, CarStatsRow, LatestPositionRow } from './car.types.js';

/** VIN 脱敏：仅保留前 4 位（如 DEMO***） */
export function maskVin(vin: string): string {
  const visible = vin.slice(0, 4);
  return `${visible}${'*'.repeat(3)}`;
}

export function mapCarRow(row: CarRow, stats: CarStatsRow | null): CarSummary {
  return {
    id: row.id,
    name: row.name,
    model: row.model,
    marketingName: row.marketing_name,
    trimBadging: row.trim_badging,
    vinMasked: maskVin(row.vin),
    displayPriority: row.display_priority,
    odometerKm: null,
    usableKwhNew: toNumberOrNull(row.usable_kwh_new),
    dataStartDate: toIsoOrNull(stats?.first_date_utc ?? null),
    dataEndDate: toIsoOrNull(stats?.last_date_utc ?? null),
    positionCount: stats?.position_count ?? 0,
    driveCount: row.drive_count,
    chargeCount: row.charge_count,
  };
}

export function mapLatestPosition(row: LatestPositionRow): LatestPosition {
  return {
    date: toIsoOrNull(row.date_utc) ?? new Date(0).toISOString(),
    latitude: toNumberOrNull(row.latitude) ?? 0,
    longitude: toNumberOrNull(row.longitude) ?? 0,
    speedKmh: row.speed,
    powerKw: row.power,
    batteryLevel: row.battery_level,
    usableBatteryLevel: row.usable_battery_level,
    ratedRangeKm: toNumberOrNull(row.rated_battery_range_km),
    idealRangeKm: toNumberOrNull(row.ideal_battery_range_km),
    estRangeKm: toNumberOrNull(row.est_battery_range_km),
    odometerKm: row.odometer,
    outsideTempC: toNumberOrNull(row.outside_temp),
    insideTempC: toNumberOrNull(row.inside_temp),
    elevationM: row.elevation,
    isClimateOn: row.is_climate_on,
  };
}
