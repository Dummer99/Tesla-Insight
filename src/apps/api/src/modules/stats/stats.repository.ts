import { toUtcTimestamp } from '../../common/utils/index.js';
import { loadSql, readOnlyQuery } from '../../infra/teslamate/index.js';
import type {
  ChargeSummaryRow,
  CostSummaryRow,
  TempConsumptionRow,
  DailyDistanceRow,
  DriveSummaryRow,
  EnergySummaryRow,
  EnergyTrendRow,
  RankedDriveRow,
  StateRow,
  StatesSummaryRow,
} from './stats.types.js';

export async function selectDriveSummary(
  carId: number,
  from: Date,
  to: Date,
): Promise<DriveSummaryRow> {
  const rows = await readOnlyQuery<DriveSummaryRow>(
    loadSql('stats/drive-summary.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'interactive', maxRows: 1 },
  );
  return (
    rows[0] ?? {
      trips: 0,
      total_km: 0,
      total_minutes: 0,
      total_ascent_m: 0,
      total_descent_m: 0,
      max_speed_kmh: 0,
      avg_outside_temp_c: null,
    }
  );
}

export async function selectDailyDistance(
  carId: number,
  from: Date,
  to: Date,
): Promise<DailyDistanceRow[]> {
  return readOnlyQuery<DailyDistanceRow>(
    loadSql('stats/daily-distance.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'report', maxRows: 400 },
  );
}

export async function selectEnergySummary(
  carId: number,
  from: Date,
  to: Date,
): Promise<EnergySummaryRow> {
  const rows = await readOnlyQuery<EnergySummaryRow>(
    loadSql('stats/energy-summary.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'report', maxRows: 1 },
  );
  return rows[0] ?? { net_energy_kwh: 0 };
}

export async function selectEnergyTrend(
  carId: number,
  from: Date,
  to: Date,
): Promise<EnergyTrendRow[]> {
  return readOnlyQuery<EnergyTrendRow>(
    loadSql('stats/energy-trend.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'report', maxRows: 400 },
  );
}

export async function selectChargeSummary(
  carId: number,
  from: Date,
  to: Date,
): Promise<ChargeSummaryRow> {
  const rows = await readOnlyQuery<ChargeSummaryRow>(
    loadSql('stats/charge-summary.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'interactive', maxRows: 1 },
  );
  return (
    rows[0] ?? {
      charge_count: 0,
      completed_count: 0,
      ongoing_count: 0,
      energy_added_kwh: 0,
      dc_count: 0,
    }
  );
}

export async function selectStatesOverlap(
  carId: number,
  from: Date,
  to: Date,
): Promise<StateRow[]> {
  return readOnlyQuery<StateRow>(
    loadSql('stats/states-today.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'interactive', maxRows: 500 },
  );
}

export async function selectStatesSummary(
  carId: number,
  from: Date,
  to: Date,
): Promise<StatesSummaryRow> {
  const rows = await readOnlyQuery<StatesSummaryRow>(
    loadSql('stats/states-summary.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'report', maxRows: 1 },
  );
  return rows[0] ?? { online_sec: 0, offline_sec: 0, asleep_sec: 0 };
}

export async function selectCostSummary(
  carId: number,
  from: Date,
  to: Date,
): Promise<CostSummaryRow[]> {
  return readOnlyQuery<CostSummaryRow>(
    loadSql('stats/cost-summary.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'interactive', maxRows: 500 },
  );
}

export async function selectRankedDrives(
  carId: number,
  from: Date,
  to: Date,
): Promise<RankedDriveRow[]> {
  return readOnlyQuery<RankedDriveRow>(
    loadSql('stats/report-drive-ranking.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'report', maxRows: 2 },
  );
}

/** 温度区间能耗（只读聚合）：按行程功率积分净耗电 + 车外温度分桶，口径同 energy.consumption */
export async function selectTempConsumption(
  carId: number,
  from: Date,
  to: Date,
): Promise<TempConsumptionRow[]> {
  return readOnlyQuery<TempConsumptionRow>(
    loadSql('stats/temp-consumption.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'report', maxRows: 5 },
  );
}
