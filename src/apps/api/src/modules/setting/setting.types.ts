export interface DataQualityCountsRow {
  positions: number;
  drives: number;
  charging_processes: number;
  charges: number;
  states: number;
  updates: number;
  addresses: number;
  geofences: number;
  tou_rates: number;
  import_runs: number;
  first_date_utc: Date | string | null;
  last_date_utc: Date | string | null;
}

export interface DataQualityFieldsRow {
  total: number;
  rated_range_non_null: number;
  ideal_range_non_null: number;
  elevation_non_null: number;
  tpms_non_null: number;
  power_non_null: number;
  speed_non_null: number;
  battery_level_non_null: number;
}

export interface DataQualityChargesRow {
  ongoing_processes: number;
  total_processes: number;
  total_charges: number;
}

export interface TeslaMateMetaRow {
  project_version: string | null;
  sql_revision: number;
}
