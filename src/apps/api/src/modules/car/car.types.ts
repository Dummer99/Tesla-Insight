export interface CarRow {
  id: number;
  name: string | null;
  model: string | null;
  marketing_name: string | null;
  trim_badging: string | null;
  vin: string;
  display_priority: number;
  usable_kwh_new: string | number | null;
  drive_count: number;
  charge_count: number;
}

export interface CarBasicsRow {
  id: number;
  usable_kwh_new: string | number | null;
}

export interface CarStatsRow {
  position_count: number;
  first_date_utc: Date | string | null;
  last_date_utc: Date | string | null;
}

export interface LatestPositionRow {
  date_utc: Date | string;
  latitude: string | number;
  longitude: string | number;
  speed: number | null;
  power: number | null;
  battery_level: number | null;
  usable_battery_level: number | null;
  rated_battery_range_km: string | number | null;
  ideal_battery_range_km: string | number | null;
  est_battery_range_km: string | number | null;
  odometer: number | null;
  outside_temp: string | number | null;
  inside_temp: string | number | null;
  elevation: number | null;
  is_climate_on: boolean | null;
}

export interface LatestUpdateRow {
  version: string | null;
  start_date_utc: Date | string;
}

export interface CarBasics {
  id: number;
  usableKwhNew: number | null;
}
