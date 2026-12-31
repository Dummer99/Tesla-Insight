export interface DriveRow {
  id: number;
  car_id: number;
  start_date_utc: Date | string;
  end_date_utc: Date | string | null;
  distance: number | null;
  duration_min: number | null;
  speed_max: number | null;
  power_max: number | null;
  power_min: number | null;
  start_km: number | null;
  end_km: number | null;
  ascent: number | null;
  descent: number | null;
  outside_temp_avg?: string | number | null;
  inside_temp_avg?: string | number | null;
  start_rated_range_km?: string | number | null;
  end_rated_range_km?: string | number | null;
  start_ideal_range_km?: string | number | null;
  end_ideal_range_km?: string | number | null;
  start_address_name: string | null;
  start_address_road: string | null;
  start_address_city: string | null;
  start_address_county: string | null;
  start_address_display: string | null;
  end_address_name: string | null;
  end_address_road: string | null;
  end_address_city: string | null;
  end_address_county: string | null;
  end_address_display: string | null;
}

export interface DriveTrackSignatureRow {
  position_count: number;
  max_position_id: number;
  last_position_utc: Date | string | null;
}

export interface DriveSimilarRow extends DriveRow {
  same_route: boolean;
}

export interface DriveCountRow {
  total: number;
  total_km: number;
  total_minutes: number;
}

export interface DriveEnergyRow {
  drive_id: number;
  energy_kwh: number;
}

/** 列式聚合结果：每列一个数组（与 drive-positions.sql 的 array_agg 对应） */
export interface DrivePositionsRow {
  total_rows: number;
  picked_rows: number;
  t_sec: number[] | null;
  latitude: number[] | null;
  longitude: number[] | null;
  speed: Array<number | null> | null;
  power: Array<number | null> | null;
  battery_level: Array<number | null> | null;
  usable_battery_level: Array<number | null> | null;
  elevation: Array<number | null> | null;
  is_climate_on: Array<boolean | null> | null;
  battery_heater_on: Array<boolean | null> | null;
}

export interface DriveListQuery {
  carId: number;
  from: string;
  to: string;
  page: number;
  pageSize: number;
  sort?: string;
  maxDistanceKm?: number;
  /** 标签筛选（app.drive_annotations.tags 精确匹配） */
  tag?: string;
  /** 关键词搜索（起终点地址 / 地址描述 / 行程 ID） */
  q?: string;
}

export interface DriveIdParams {
  id: number;
}

export interface DriveDetailQuery {
  carId: number;
}

export interface DriveDrivingSummaryRow {
  moving_sec: number;
  overspeed_sec: number;
  idle_sec: number;
  hard_accel_count: number;
  hard_brake_count: number;
}

export interface DriveDrivingEventRow {
  kind: 'accel' | 'brake';
  t_sec: number;
  latitude: number | null;
  longitude: number | null;
  speed_kmh: number | null;
  accel_g: number;
}
