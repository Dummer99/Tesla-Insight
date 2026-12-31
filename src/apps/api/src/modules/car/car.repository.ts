import { toUtcTimestamp } from '../../common/utils/index.js';
import { readOnlyQuery } from '../../infra/teslamate/index.js';
import { loadSql } from '../../infra/teslamate/sql-loader.js';
import type {
  CarBasicsRow,
  CarRow,
  CarStatsRow,
  LatestPositionRow,
  LatestUpdateRow,
} from './car.types.js';

/**
 * 车辆模块 Repository：只经 infra/teslamate 只读访问 TeslaMate 表。
 * 全局车辆查询（cars 表本身）以占位 carId=1 声明 scope，语义上不带车辆过滤。
 */
const GLOBAL_SCOPE_CAR_ID = 1;

export async function selectCars(): Promise<CarRow[]> {
  return readOnlyQuery<CarRow>(loadSql('car/car-list.sql'), [], { carId: GLOBAL_SCOPE_CAR_ID });
}

export async function selectCarBasics(carId: number): Promise<CarBasicsRow | null> {
  const rows = await readOnlyQuery<CarBasicsRow>(loadSql('car/car-basics.sql'), [carId], { carId });
  return rows[0] ?? null;
}

export async function selectCarStats(
  carId: number,
  from: Date,
  to: Date,
): Promise<CarStatsRow | null> {
  const rows = await readOnlyQuery<CarStatsRow>(
    loadSql('car/car-stats.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
  );
  return rows[0] ?? null;
}

export async function selectLatestPosition(
  carId: number,
  from: Date,
  to: Date,
): Promise<LatestPositionRow | null> {
  const rows = await readOnlyQuery<LatestPositionRow>(
    loadSql('car/car-latest-position.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
  );
  return rows[0] ?? null;
}

export async function selectLatestUpdate(carId: number): Promise<LatestUpdateRow | null> {
  const rows = await readOnlyQuery<LatestUpdateRow>(loadSql('car/car-latest-update.sql'), [carId], {
    carId,
  });
  return rows[0] ?? null;
}
