import { toUtcTimestamp } from '../../common/utils/index.js';
import { loadSql, readOnlyQuery } from '../../infra/teslamate/index.js';
import type {
  ChargeAnalysisHourlyRow,
  ChargeAnalysisStationRow,
  ChargeAnalysisSummaryRow,
  ChargeDetailRow,
  ChargeListRow,
  ChargeSampleRow,
  ChargeSummaryRow,
} from './charge.types.js';

export interface ChargeListParams {
  carId: number;
  from: Date;
  to: Date;
  limit: number;
  offset: number;
  /** 搜索关键词 LIKE 模式（已转义 % _ 反斜杠），null 表示不过滤 */
  searchPattern: string | null;
}

export async function selectChargeRows(params: ChargeListParams): Promise<ChargeListRow[]> {
  return readOnlyQuery<ChargeListRow>(
    loadSql('charge/charge-list.sql'),
    [
      params.carId,
      toUtcTimestamp(params.from),
      toUtcTimestamp(params.to),
      params.limit,
      params.offset,
      params.searchPattern,
    ],
    { carId: params.carId, from: params.from, to: params.to },
    { kind: 'interactive', maxRows: params.limit },
  );
}

export async function selectChargeSummary(
  carId: number,
  from: Date,
  to: Date,
  searchPattern: string | null = null,
): Promise<ChargeSummaryRow | null> {
  const rows = await readOnlyQuery<ChargeSummaryRow>(
    loadSql('charge/charge-summary.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to), searchPattern],
    { carId, from, to },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? null;
}

export async function selectChargeById(
  carId: number,
  chargeId: number,
): Promise<ChargeDetailRow | null> {
  const rows = await readOnlyQuery<ChargeDetailRow>(
    loadSql('charge/charge-detail.sql'),
    [carId, chargeId],
    { carId, chargingProcessId: chargeId },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? null;
}

/**
 * 充电采样明细。charges 表无 car_id 列：归属校验由调用方先经 selectChargeById(carId, id)
 * 确认该充电过程属于车辆后再调用。
 */
export async function selectChargeSamples(
  chargingProcessId: number,
  limit: number,
): Promise<ChargeSampleRow[]> {
  return readOnlyQuery<ChargeSampleRow>(
    loadSql('charge/charge-samples.sql'),
    [chargingProcessId, limit],
    { carId: 1, chargingProcessId },
    { kind: 'interactive', maxRows: 5000 },
  );
}

/* ============================ 充电分析（只读聚合） ============================ */

export async function selectChargeAnalysisSummary(
  carId: number,
  from: Date,
  to: Date,
): Promise<ChargeAnalysisSummaryRow | null> {
  const rows = await readOnlyQuery<ChargeAnalysisSummaryRow>(
    loadSql('charge/charge-analysis-summary.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? null;
}

export async function selectChargeAnalysisHourly(
  carId: number,
  from: Date,
  to: Date,
): Promise<ChargeAnalysisHourlyRow[]> {
  return readOnlyQuery<ChargeAnalysisHourlyRow>(
    loadSql('charge/charge-analysis-hourly.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'interactive', maxRows: 24 },
  );
}

export async function selectChargeAnalysisStations(
  carId: number,
  from: Date,
  to: Date,
  limit: number,
): Promise<ChargeAnalysisStationRow[]> {
  return readOnlyQuery<ChargeAnalysisStationRow>(
    loadSql('charge/charge-analysis-stations.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to), limit],
    { carId, from, to },
    { kind: 'interactive', maxRows: limit },
  );
}
