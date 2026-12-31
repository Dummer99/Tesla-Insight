import type { StatsTrendPoint, TrendGranularity } from '@tesla-insight/shared';
import { getShanghaiPeriodRange, roundTo } from '../../common/utils/index.js';

export interface DailyTrendInput {
  day: string;
  km: number;
  energyKwh: number | null;
  avgTempC: number | null;
}

/** 日 → 桶键：day 原样；week 取所在周的周一日期；month 取 YYYY-MM */
export function trendBucketKey(day: string, granularity: TrendGranularity): string {
  if (granularity === 'day') return day;
  if (granularity === 'month') return day.slice(0, 7);
  return getShanghaiPeriodRange('week', day).fromDate;
}

/**
 * 将每日序列按粒度聚合为趋势点：
 * - km / energyKwh 求和（能量在全桶无数据时为 null，不补 0）；
 * - 能耗 = ΣenergyKwh × 1000 ÷ Σkm，仅当能量为正且里程 ≥ 0.1 km 时输出；
 * - 温度取桶内非空日均温的简单平均。
 */
export function aggregateTrend(
  daily: readonly DailyTrendInput[],
  granularity: TrendGranularity,
): StatsTrendPoint[] {
  interface Bucket {
    km: number;
    energyKwh: number;
    hasEnergy: boolean;
    tempSum: number;
    tempCount: number;
  }
  const buckets = new Map<string, Bucket>();

  for (const item of daily) {
    const key = trendBucketKey(item.day, granularity);
    const bucket = buckets.get(key) ?? {
      km: 0,
      energyKwh: 0,
      hasEnergy: false,
      tempSum: 0,
      tempCount: 0,
    };
    bucket.km += item.km;
    if (item.energyKwh !== null) {
      bucket.energyKwh += item.energyKwh;
      bucket.hasEnergy = true;
    }
    if (item.avgTempC !== null) {
      bucket.tempSum += item.avgTempC;
      bucket.tempCount += 1;
    }
    buckets.set(key, bucket);
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucket, value]) => {
      const energyKwh = value.hasEnergy ? roundTo(value.energyKwh, 2) : null;
      const consumptionWhKm =
        energyKwh !== null && energyKwh > 0 && value.km >= 0.1
          ? roundTo((energyKwh * 1000) / value.km, 1)
          : null;
      return {
        bucket,
        km: roundTo(value.km, 1),
        energyKwh,
        consumptionWhKm,
        avgTempC: value.tempCount > 0 ? roundTo(value.tempSum / value.tempCount, 1) : null,
      };
    });
}
