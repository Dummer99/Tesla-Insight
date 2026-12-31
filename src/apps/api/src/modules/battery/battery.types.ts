export interface ChargeSnapshotSourceRow {
  id: number;
  car_id: number;
  end_date_utc: Date | string;
  start_battery_level: number | null;
  end_battery_level: number | null;
  end_rated_range_km: string | number | null;
  charge_energy_added: string | number | null;
  charge_energy_used: string | number | null;
}

export interface DriveRangeSummaryRow {
  trips_total: number;
  trips_with_range: number;
  actual_km: number;
  rated_drop_km: number;
  trips_used: number;
}

export interface ChargeHabitsRow {
  total_charges: number;
  completed_charges: number;
  ongoing_charges: number;
  dc_count: number;
  ac_count: number;
  avg_duration_min: number | null;
  full_charge_count: number;
  low_soc_count: number;
  outside_temp_avg: number | null;
}

export interface BatteryProfileUpdateBody {
  nominalRatedRangeKm?: number | null | undefined;
  usableKwhNew?: number | null | undefined;
  note?: string | null | undefined;
}

export interface BatteryProfileData {
  nominalRatedRangeKm: number | null;
  usableKwhNew: number | null;
  note: string | null;
  updatedAt: string | null;
}
