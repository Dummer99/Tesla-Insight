import {
  DISPLAY_TIMEZONE,
  SOH_MIN_SAMPLES,
  SOH_MIN_SOC,
  type BatteryCaptureResponse,
  type BatteryCapacitySample,
  type BatteryOverviewResponse,
  type BatteryProfileResponse,
  type BatterySohPoint,
} from '@tesla-insight/shared';
import { roundTo, toIsoOrNull, toNumberOrNull } from '../../common/utils/index.js';
import { cache } from '../../infra/cache/index.js';
import { getCarSummary } from '../car/index.js';
import {
  computeBatterySoh,
  computeCapacityEst,
  computeChargingHabitScore,
  computeRangeAchievement,
} from '../metric/index.js';
import * as batteryRepository from './battery.repository.js';
import type {
  BatteryProfileData,
  BatteryProfileUpdateBody,
  ChargeSnapshotSourceRow,
} from './battery.types.js';

const HISTORY_START = new Date('2000-01-01T00:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

interface SourceComputation {
  capturedAt: Date;
  soc: number | null;
  ratedRangeKm: number | null;
  deltaSocPct: number | null;
  addedKwh: number | null;
  capacityEst: number | null;
}

function computeSource(row: ChargeSnapshotSourceRow): SourceComputation {
  const startSoc = row.start_battery_level;
  const endSoc = row.end_battery_level;
  const deltaSocPct = startSoc !== null && endSoc !== null ? endSoc - startSoc : null;
  const addedKwh = toNumberOrNull(row.charge_energy_added);
  return {
    capturedAt: new Date(toIsoOrNull(row.end_date_utc) ?? Date.now()),
    soc: endSoc,
    ratedRangeKm: toNumberOrNull(row.end_rated_range_km),
    deltaSocPct,
    addedKwh,
    capacityEst: computeCapacityEst({ addedKwh, deltaSocPct }),
  };
}

function sameNullableNumber(previous: unknown, next: number | null): boolean {
  const prev = batteryRepository.decimalToNumber(previous);
  return prev === next;
}

/** 幂等回填/同步快照：仅当样本值变化时写入 app.battery_snapshots */
async function applySnapshots(
  carId: number,
  rows: readonly ChargeSnapshotSourceRow[],
): Promise<{ captured: number; totalSnapshots: number }> {
  const existing = await batteryRepository.selectSnapshots(carId);
  const byProcess = new Map(
    existing
      .filter((snapshot) => snapshot.chargingProcessId !== null)
      .map((snapshot) => [snapshot.chargingProcessId as number, snapshot]),
  );
  let captured = 0;
  for (const row of rows) {
    const computed = computeSource(row);
    const previous = byProcess.get(row.id);
    if (
      previous &&
      (previous.soc ?? null) === computed.soc &&
      sameNullableNumber(previous.ratedRangeKm, computed.ratedRangeKm) &&
      sameNullableNumber(previous.capacityEst, computed.capacityEst)
    ) {
      continue;
    }
    await batteryRepository.upsertSnapshot(carId, row.id, {
      capturedAt: computed.capturedAt,
      soc: computed.soc,
      ratedRangeKm: computed.ratedRangeKm,
      capacityEst: computed.capacityEst,
    });
    captured += 1;
  }
  const totalSnapshots =
    captured > 0 ? (await batteryRepository.selectSnapshots(carId)).length : existing.length;
  return { captured, totalSnapshots };
}

export async function captureSnapshots(carId: number): Promise<BatteryCaptureResponse> {
  const rows = await batteryRepository.selectChargeSnapshotSource(carId);
  const result = await applySnapshots(carId, rows);
  return { carId, captured: result.captured, totalSnapshots: result.totalSnapshots };
}

async function loadProfile(carId: number): Promise<BatteryProfileData> {
  const profile = await batteryRepository.selectProfile(carId);
  if (!profile) {
    return { nominalRatedRangeKm: null, usableKwhNew: null, note: null, updatedAt: null };
  }
  return {
    nominalRatedRangeKm: batteryRepository.decimalToNumber(profile.nominalRatedRangeKm),
    usableKwhNew: batteryRepository.decimalToNumber(profile.usableKwhNew),
    note: profile.note,
    updatedAt: toIsoOrNull(profile.updatedAt),
  };
}

export async function updateProfile(
  carId: number,
  body: BatteryProfileUpdateBody,
): Promise<BatteryProfileResponse> {
  await getCarSummary(carId);
  const current = await loadProfile(carId);
  const nominalRatedRangeKm =
    body.nominalRatedRangeKm === undefined ? current.nominalRatedRangeKm : body.nominalRatedRangeKm;
  const usableKwhNew = body.usableKwhNew === undefined ? current.usableKwhNew : body.usableKwhNew;
  const note = body.note === undefined ? current.note : body.note;
  const saved = await batteryRepository.upsertProfile(carId, {
    nominalRatedRangeKm,
    usableKwhNew,
    note,
  });
  // usable_kwh_new 参与行程耗电口径：失效行程详情缓存
  cache.invalidatePrefix('insight:drive:detail:');
  return {
    carId,
    nominalRatedRangeKm: batteryRepository.decimalToNumber(saved.nominalRatedRangeKm),
    usableKwhNew: batteryRepository.decimalToNumber(saved.usableKwhNew),
    note: saved.note,
    updatedAt: toIsoOrNull(saved.updatedAt) ?? new Date().toISOString(),
  };
}

export async function getBatteryOverview(carId: number): Promise<BatteryOverviewResponse> {
  await getCarSummary(carId);
  const now = new Date();
  const to = new Date(now.getTime() + DAY_MS);

  const sourceRows = await batteryRepository.selectChargeSnapshotSource(carId);
  const captureResult = await applySnapshots(carId, sourceRows);

  const [snapshots, profile, rangeRow, habitsRow] = await Promise.all([
    batteryRepository.selectSnapshots(carId),
    loadProfile(carId),
    batteryRepository.selectDriveRangeSummary(carId),
    batteryRepository.selectChargeHabits(carId, HISTORY_START, to),
  ]);

  // ---- SOH：SOC ≥ 95% 的满充样本 / 标称额定续航 ----
  const nominal = profile.nominalRatedRangeKm;
  const fullSamples = snapshots
    .filter((snapshot) => (snapshot.soc ?? 0) >= SOH_MIN_SOC && snapshot.ratedRangeKm !== null)
    .flatMap((snapshot) => {
      const ratedRangeKm = batteryRepository.decimalToNumber(snapshot.ratedRangeKm);
      const capturedAt = toIsoOrNull(snapshot.capturedAt);
      if (ratedRangeKm === null || capturedAt === null) return [];
      return [{ capturedAt, soc: snapshot.soc ?? 0, ratedRangeKm }];
    });

  const series: BatterySohPoint[] =
    nominal === null
      ? []
      : fullSamples.flatMap((sample) => {
          const sohPct = computeBatterySoh({
            ratedRangeKm: sample.ratedRangeKm,
            nominalRangeKm: nominal,
          });
          return sohPct === null ? [] : [{ ...sample, sohPct }];
        });
  const latestPoint = series[series.length - 1] ?? null;
  const sampleCount = fullSamples.length;
  const dataReady = nominal !== null && series.length > 0 && sampleCount >= SOH_MIN_SAMPLES;
  const reason =
    nominal === null
      ? ('NOMINAL_RANGE_NOT_CONFIGURED' as const)
      : sampleCount === 0
        ? ('DATA_NOT_READY' as const)
        : null;

  // ---- 容量估算：仅 ΔSOC ≥ 30% 的充电样本 ----
  const capacitySamples: BatteryCapacitySample[] = sourceRows.flatMap((row) => {
    const computed = computeSource(row);
    if (
      computed.capacityEst === null ||
      computed.addedKwh === null ||
      computed.deltaSocPct === null
    ) {
      return [];
    }
    return [
      {
        chargingProcessId: row.id,
        endedAt: computed.capturedAt.toISOString(),
        addedKwh: roundTo(computed.addedKwh, 2),
        deltaSocPct: computed.deltaSocPct,
        capacityKwh: computed.capacityEst,
      },
    ];
  });
  const capacityValues = capacitySamples.map((sample) => sample.capacityKwh);
  const latestKwh = capacityValues[capacityValues.length - 1] ?? null;
  const averageKwh =
    capacityValues.length > 0
      ? roundTo(capacityValues.reduce((sum, value) => sum + value, 0) / capacityValues.length, 1)
      : null;

  // ---- 续航达成率 ----
  const rangeAchievement = computeRangeAchievement({
    actualKm: rangeRow.actual_km,
    ratedDropKm: rangeRow.rated_drop_km,
    tripsUsed: rangeRow.trips_used,
    tripsExcluded: Math.max(0, rangeRow.trips_total - rangeRow.trips_used),
  });

  return {
    carId,
    timezone: DISPLAY_TIMEZONE,
    generatedAt: now.toISOString(),
    captured: {
      newSnapshots: captureResult.captured,
      totalSnapshots: captureResult.totalSnapshots,
    },
    profile: {
      nominalRatedRangeKm: profile.nominalRatedRangeKm,
      usableKwhNew: profile.usableKwhNew,
      note: profile.note,
      updatedAt: profile.updatedAt,
    },
    soh: {
      metricId: 'battery.soh',
      value: latestPoint?.sohPct ?? null,
      nominalRangeKm: nominal,
      nominalSource: nominal !== null ? 'profile' : null,
      latestRatedRangeKm: latestPoint?.ratedRangeKm ?? null,
      sampleCount,
      minSamples: SOH_MIN_SAMPLES,
      dataReady,
      reason,
      series,
    },
    capacity: {
      metricId: 'battery.capacity_est',
      latestKwh,
      averageKwh,
      samples: capacitySamples,
    },
    rangeAchievement: {
      metricId: 'battery.range_achievement',
      value: rangeAchievement.value,
      actualKm: rangeAchievement.actualKm,
      ratedDropKm: rangeAchievement.ratedDropKm,
      tripsUsed: rangeAchievement.tripsUsed,
      tripsExcluded: rangeAchievement.tripsExcluded,
    },
    habits: {
      totalCharges: habitsRow.total_charges,
      completedCharges: habitsRow.completed_charges,
      ongoingCharges: habitsRow.ongoing_charges,
      dcCount: habitsRow.dc_count,
      acCount: habitsRow.ac_count,
      avgDurationMin: habitsRow.avg_duration_min,
      fullChargeCount: habitsRow.full_charge_count,
      lowSocCount: habitsRow.low_soc_count,
      outsideTempAvgC: habitsRow.outside_temp_avg,
    },
    habitScore: {
      metricId: 'charging.habit_score',
      ...computeChargingHabitScore({
        completedCharges: habitsRow.completed_charges,
        dcCount: habitsRow.dc_count,
        lowSocCount: habitsRow.low_soc_count,
      }),
      note: habitsRow.completed_charges > 0 ? null : 'DATA_NOT_READY',
    },
  };
}
