import { toUtcTimestamp } from '../../common/utils/index.js';
import { loadSql, readOnlyQuery } from '../../infra/teslamate/index.js';
import type {
  ChargingPlaceRow,
  FrequentPlaceRow,
  HeatmapCellRow,
  RegionRow,
  StayAddressRow,
} from './location.types.js';

export async function selectHeatmapCells(
  carId: number,
  from: Date,
  to: Date,
  limit: number,
): Promise<HeatmapCellRow[]> {
  return readOnlyQuery<HeatmapCellRow>(
    loadSql('location/heatmap.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to), limit],
    { carId, from, to },
    { kind: 'report', maxRows: limit },
  );
}

export async function selectFrequentPlaces(
  carId: number,
  limit: number,
): Promise<FrequentPlaceRow[]> {
  return readOnlyQuery<FrequentPlaceRow>(
    loadSql('location/frequent-places.sql'),
    [carId, limit],
    { carId },
    { kind: 'interactive', maxRows: limit },
  );
}

export async function selectRegions(carId: number, limit: number): Promise<RegionRow[]> {
  return readOnlyQuery<RegionRow>(
    loadSql('location/regions.sql'),
    [carId, limit],
    { carId },
    { kind: 'interactive', maxRows: limit },
  );
}

export async function selectChargingPlaces(
  carId: number,
  limit: number,
): Promise<ChargingPlaceRow[]> {
  return readOnlyQuery<ChargingPlaceRow>(
    loadSql('location/charging-places.sql'),
    [carId, limit],
    { carId },
    { kind: 'interactive', maxRows: limit },
  );
}

export async function selectStayAddresses(carId: number, limit: number): Promise<StayAddressRow[]> {
  return readOnlyQuery<StayAddressRow>(
    loadSql('location/stay-points.sql'),
    [carId, limit],
    { carId },
    { kind: 'interactive', maxRows: limit },
  );
}
