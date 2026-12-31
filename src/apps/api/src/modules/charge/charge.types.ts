export interface ChargeListRow {
  id: number;
  car_id: number;
  start_date_utc: Date | string;
  end_date_utc: Date | string | null;
  charge_energy_added: string | number | null;
  charge_energy_used: string | number | null;
  duration_min: number | null;
  start_battery_level: number | null;
  end_battery_level: number | null;
  start_rated_range_km: string | number | null;
  end_rated_range_km: string | number | null;
  outside_temp_avg: string | number | null;
  cost: string | number | null;
  cost_tou: string | number | null;
  teslamate_override_cost: string | number | null;
  address_name: string | null;
  address_road: string | null;
  address_city: string | null;
  address_county: string | null;
  address_display: string | null;
  peak_power_kw: number | null;
  is_dc: boolean | null;
  sample_count: number;
}

export interface ChargeSummaryRow {
  total: number;
  total_energy_added_kwh: number;
  ongoing_count: number;
  dc_count: number;
}

export interface ChargeDetailRow {
  id: number;
  car_id: number;
  start_date_utc: Date | string;
  end_date_utc: Date | string | null;
  charge_energy_added: string | number | null;
  charge_energy_used: string | number | null;
  duration_min: number | null;
  start_battery_level: number | null;
  end_battery_level: number | null;
  start_rated_range_km: string | number | null;
  end_rated_range_km: string | number | null;
  outside_temp_avg: string | number | null;
  cost: string | number | null;
  geofence_id: number | null;
  address_name: string | null;
  address_road: string | null;
  address_city: string | null;
  address_county: string | null;
  address_display: string | null;
}

export interface ChargeSampleRow {
  date_utc: Date | string;
  charger_power: number;
  charger_voltage: number | null;
  charger_actual_current: number | null;
  charger_phases: number | null;
  battery_level: number | null;
  charge_energy_added: string | number | null;
  outside_temp: string | number | null;
  battery_heater_on: boolean | null;
  fast_charger_present: boolean | null;
}

export interface ChargeListQuery {
  carId: number;
  from: string;
  to: string;
  page: number;
  pageSize: number;
  /** 关键词搜索（充电地点地址 / 描述 / ID） */
  q?: string;
}

export interface ChargeIdParams {
  id: number;
}

export interface ChargeDetailQuery {
  carId: number;
}

export interface ChargeAnalysisSummaryRow {
  charge_count: number;
  dc_count: number;
  ac_count: number;
  unknown_count: number;
  total_energy_kwh: number;
  dc_energy_kwh: number;
  ac_energy_kwh: number;
  total_duration_min: number;
}

export interface ChargeAnalysisHourlyRow {
  hour: number;
  charge_count: number;
  energy_kwh: number;
}

export interface ChargeAnalysisStationRow {
  address_id: number | null;
  address_name: string | null;
  address_road: string | null;
  address_city: string | null;
  address_county: string | null;
  address_display: string | null;
  charge_count: number;
  energy_kwh: number;
  last_charge_utc: Date | string | null;
  station_total: number;
}

export interface ChargeAnalysisQuery {
  carId: number;
  from: string;
  to: string;
}
