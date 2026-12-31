import { MIN_TRIP_KM, type DriveListItem } from '@tesla-insight/shared';
import { pickAddressLabel } from '../../common/utils/address.js';
import { roundTo, toIsoOrNull, toNumberOrNull } from '../../common/utils/index.js';
import type { DriveRow } from './drive.types.js';

export function startAddressLabel(row: DriveRow): string | null {
  return pickAddressLabel({
    name: row.start_address_name,
    road: row.start_address_road,
    county: row.start_address_county,
    city: row.start_address_city,
    display: row.start_address_display,
  });
}

export function endAddressLabel(row: DriveRow): string | null {
  return pickAddressLabel({
    name: row.end_address_name,
    road: row.end_address_road,
    county: row.end_address_county,
    city: row.end_address_city,
    display: row.end_address_display,
  });
}

export interface DriveAnnotationEntry {
  tags: string[];
  note: string | null;
}

/** 行 → 列表项；energyKwh 为功率积分净耗电（kWh），用于派生能耗 consumptionWhKm */
export function mapDriveRow(
  row: DriveRow,
  energyKwh: number | null,
  annotation: DriveAnnotationEntry | null = null,
): DriveListItem {
  const distanceKm = row.distance;
  const roundedEnergy = energyKwh === null ? null : roundTo(energyKwh, 2);
  const consumptionWhKm =
    roundedEnergy !== null && distanceKm !== null && distanceKm >= MIN_TRIP_KM
      ? roundTo((roundedEnergy * 1000) / distanceKm, 1)
      : null;

  return {
    id: row.id,
    carId: row.car_id,
    startDate: toIsoOrNull(row.start_date_utc) ?? new Date(0).toISOString(),
    endDate: toIsoOrNull(row.end_date_utc),
    distanceKm,
    durationMin: row.duration_min,
    speedMaxKmh: row.speed_max,
    powerMaxKw: row.power_max,
    powerMinKw: row.power_min,
    startKm: row.start_km,
    endKm: row.end_km,
    startAddress: startAddressLabel(row),
    endAddress: endAddressLabel(row),
    ascentM: row.ascent,
    descentM: row.descent,
    energyKwh: roundedEnergy,
    consumptionWhKm,
    tags: annotation?.tags ?? [],
    note: annotation?.note ?? null,
  };
}

export function mapOptionalNumber(value: string | number | null | undefined): number | null {
  return toNumberOrNull(value ?? null);
}
