import { toUtcTimestamp } from '../../common/utils/index.js';
import { getPrisma } from '../../infra/prisma/index.js';
import { loadSql, readOnlyQuery } from '../../infra/teslamate/index.js';
import type {
  ChargeHabitsRow,
  ChargeSnapshotSourceRow,
  DriveRangeSummaryRow,
} from './battery.types.js';

/** 只读：已完成充电过程中的满充/容量样本来源 */
export async function selectChargeSnapshotSource(
  carId: number,
): Promise<ChargeSnapshotSourceRow[]> {
  return readOnlyQuery<ChargeSnapshotSourceRow>(
    loadSql('battery/charge-snapshot-source.sql'),
    [carId],
    { carId },
    { kind: 'interactive', maxRows: 500 },
  );
}

export async function selectDriveRangeSummary(carId: number): Promise<DriveRangeSummaryRow> {
  const rows = await readOnlyQuery<DriveRangeSummaryRow>(
    loadSql('battery/drive-range-summary.sql'),
    [carId],
    { carId },
    { kind: 'interactive', maxRows: 1 },
  );
  return (
    rows[0] ?? {
      trips_total: 0,
      trips_with_range: 0,
      actual_km: 0,
      rated_drop_km: 0,
      trips_used: 0,
    }
  );
}

export async function selectChargeHabits(
  carId: number,
  from: Date,
  to: Date,
): Promise<ChargeHabitsRow> {
  const rows = await readOnlyQuery<ChargeHabitsRow>(
    loadSql('battery/charge-habits.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'interactive', maxRows: 1 },
  );
  return (
    rows[0] ?? {
      total_charges: 0,
      completed_charges: 0,
      ongoing_charges: 0,
      dc_count: 0,
      ac_count: 0,
      avg_duration_min: null,
      full_charge_count: 0,
      low_soc_count: 0,
      outside_temp_avg: null,
    }
  );
}

/** app.battery_snapshots（本项目自建表，可读写） */
export async function selectSnapshots(carId: number) {
  return getPrisma().batterySnapshot.findMany({
    where: { carId },
    orderBy: [{ capturedAt: 'asc' }, { id: 'asc' }],
  });
}

export async function upsertSnapshot(
  carId: number,
  chargingProcessId: number,
  data: {
    capturedAt: Date;
    soc: number | null;
    ratedRangeKm: number | null;
    capacityEst: number | null;
  },
) {
  return getPrisma().batterySnapshot.upsert({
    where: { carId_chargingProcessId: { carId, chargingProcessId } },
    create: {
      carId,
      chargingProcessId,
      capturedAt: data.capturedAt,
      soc: data.soc,
      ratedRangeKm: data.ratedRangeKm,
      capacityEst: data.capacityEst,
      source: 'charge_end',
    },
    update: {
      capturedAt: data.capturedAt,
      soc: data.soc,
      ratedRangeKm: data.ratedRangeKm,
      capacityEst: data.capacityEst,
      source: 'charge_end',
    },
  });
}

/** app.car_profiles（标称额定续航 / 新车可用容量，可读写） */
export async function selectProfile(carId: number) {
  return getPrisma().carProfile.findUnique({ where: { carId } });
}

export async function upsertProfile(
  carId: number,
  data: { nominalRatedRangeKm: number | null; usableKwhNew: number | null; note: string | null },
) {
  return getPrisma().carProfile.upsert({
    where: { carId },
    create: {
      carId,
      nominalRatedRangeKm: data.nominalRatedRangeKm,
      usableKwhNew: data.usableKwhNew,
      note: data.note,
    },
    update: {
      nominalRatedRangeKm: data.nominalRatedRangeKm,
      usableKwhNew: data.usableKwhNew,
      note: data.note,
    },
  });
}

export function decimalToNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
