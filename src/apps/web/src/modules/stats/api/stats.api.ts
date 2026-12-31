import type {
  ReportPeriodKind,
  StatsReportResponse,
  StatsTrendResponse,
  TrendGranularity,
} from '@tesla-insight/shared';
import { request } from '../../../api/http';

export function getStatsReport(
  carId: number,
  period: ReportPeriodKind,
  date?: string,
): Promise<StatsReportResponse> {
  return request<StatsReportResponse>({
    method: 'GET',
    url: '/stats/report',
    params: date ? { carId, period, date } : { carId, period },
  });
}

export function getStatsTrend(
  carId: number,
  params: { from: string; to: string; granularity: TrendGranularity },
): Promise<StatsTrendResponse> {
  return request<StatsTrendResponse>({
    method: 'GET',
    url: '/stats/trend',
    params: { carId, ...params },
  });
}

/** 导出下载链接（CSV 直接由浏览器下载，不走 JSON 包络） */
export function buildExportUrl(
  dataset: 'drives' | 'charges',
  carId: number,
  from: string,
  to: string,
): string {
  const base = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';
  const query = new URLSearchParams({ carId: String(carId), from, to });
  return `${base}/stats/export/${dataset}.csv?${query.toString()}`;
}
