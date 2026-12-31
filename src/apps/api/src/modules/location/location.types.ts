export interface HeatmapCellRow {
  latitude: number;
  longitude: number;
  samples: number;
  avg_speed: number | null;
}

export interface FrequentPlaceRow {
  address_id: number;
  visits: number;
  total_km: number;
  name: string | null;
  road: string | null;
  city: string | null;
  county: string | null;
  display_name: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface RegionRow {
  region: string;
  city: string | null;
  trips: number;
  km: number;
}

export interface ChargingPlaceRow {
  location: string;
  sessions: number;
  energy_kwh: number;
  latitude: number | null;
  longitude: number | null;
}

export interface StayAddressRow {
  address_id: number;
  visits: number;
  dwell_sec: number;
  name: string | null;
  road: string | null;
  city: string | null;
  county: string | null;
  display_name: string | null;
  latitude: number;
  longitude: number;
}
