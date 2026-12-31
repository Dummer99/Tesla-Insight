import { toUtcTimestamp } from '../../common/utils/index.js';
import { readOnlyQuery } from './read-only-query.js';
import type { QueryScope } from './sql-guard.js';
import { loadSql } from './sql-loader.js';

/**
 * 首条 TeslaMate 只读查询原语（落地顺序 §13.4）：drives 区间列表。
 * 供 drive 模块 Repository 调用；本层只做 SQL 执行与行映射所需的类型声明。
 */
export interface DriveListRow {
  id: number;
  car_id: number;
  start_date_utc: string | Date;
  end_date_utc: string | Date | null;
  distance: number | null;
  duration_min: number | null;
  speed_max: number | null;
  power_max: number | null;
  power_min: number | null;
  start_km: number | null;
  end_km: number | null;
  start_address_id: number | null;
  end_address_id: number | null;
  ascent: number | null;
  descent: number | null;
}

export interface DriveListQueryParams {
  carId: number;
  from: Date;
  to: Date;
  limit: number;
}

export async function selectDrivesByRange(params: DriveListQueryParams): Promise<DriveListRow[]> {
  const sql = loadSql('drive/drive-list.sql');
  const scope: QueryScope = { carId: params.carId, from: params.from, to: params.to };
  return readOnlyQuery<DriveListRow>(
    sql,
    [params.carId, toUtcTimestamp(params.from), toUtcTimestamp(params.to), params.limit],
    scope,
    { kind: 'interactive', maxRows: params.limit },
  );
}
