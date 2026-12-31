export interface DriveSummaryRow {
  trips: number;
  total_km: number;
  total_minutes: number;
  total_ascent_m: number;
  total_descent_m: number;
  max_speed_kmh: number;
  avg_outside_temp_c: number | null;
}

export interface DailyDistanceRow {
  day: string;
  km: number;
  avg_temp_c: number | null;
}

export interface EnergySummaryRow {
  net_energy_kwh: number;
}

export interface EnergyTrendRow {
  day: string;
  net_kwh: number;
}

export interface ChargeSummaryRow {
  charge_count: number;
  completed_count: number;
  ongoing_count: number;
  energy_added_kwh: number;
  dc_count: number;
}

export interface StateRow {
  state: string;
  start_date_utc: Date | string;
  end_date_utc: Date | string | null;
}

export interface StatesSummaryRow {
  online_sec: number;
  offline_sec: number;
  asleep_sec: number;
}

export interface TempConsumptionRow {
  bucket: 'lt0' | '0_10' | '10_20' | '20_30' | 'ge30';
  trips: number;
  total_km: number;
  total_energy_kwh: number;
}

export interface CostSummaryRow {
  id: number;
  charge_energy_added: string | number | null;
  base_cost: string | number | null;
  cost_tou: string | number | null;
  teslamate_override_cost: string | number | null;
}

export interface RankedDriveRow {
  role: 'best' | 'worst';
  drive_id: number;
  start_date_utc: Date | string;
  distance: number | null;
  duration_min: number | null;
  consumption_wh_km: number;
  start_address_name: string | null;
  start_address_road: string | null;
  start_address_county: string | null;
  start_address_city: string | null;
  start_address_display: string | null;
  end_address_name: string | null;
  end_address_road: string | null;
  end_address_county: string | null;
  end_address_city: string | null;
  end_address_display: string | null;
}

export interface OverviewQuery {
  carId: number;
  date?: string | undefined;
}

export interface ReportQuery {
  carId: number;
  period: 'week' | 'month' | 'year';
  date?: string | undefined;
}

export interface TrendQuery {
  carId: number;
  from?: string | undefined;
  to?: string | undefined;
  granularity: 'day' | 'week' | 'month';
}

export interface ExportQuery {
  carId: number;
  from: string;
  to: string;
}
