<script setup lang="ts">
import { computed } from 'vue';
import type { StatsReportResponse, StatsReportTempBucket } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import {
  consumptionUnitLabel,
  distanceUnitLabel,
  toDisplayConsumption,
  toDisplayDistance,
} from '../../../utils/units';

const props = defineProps<{ report: StatsReportResponse }>();
const appStore = useAppStore();

const BUCKET_LABELS: Record<StatsReportTempBucket['bucket'], string> = {
  lt0: '< 0 °C',
  '0_10': '0 – 10 °C',
  '10_20': '10 – 20 °C',
  '20_30': '20 – 30 °C',
  ge30: '≥ 30 °C',
};

const buckets = computed(() => {
  const unit = appStore.distanceUnit;
  const raw = props.report.tempConsumption.buckets;
  const displayValues = raw.map((bucket) =>
    bucket.consumptionWhKm === null ? null : toDisplayConsumption(bucket.consumptionWhKm, unit),
  );
  const maxValue = Math.max(1, ...displayValues.map((value) => value ?? 0));
  return raw.map((bucket, index) => {
    const value = displayValues[index];
    return {
      key: bucket.bucket,
      label: BUCKET_LABELS[bucket.bucket],
      valueText:
        value !== null && value !== undefined
          ? `${formatNumber(value, 0)} ${consumptionUnitLabel(unit)}`
          : DASH,
      metaText: `${bucket.trips} 段 · ${formatNumber(toDisplayDistance(bucket.totalKm, unit), 1)} ${distanceUnitLabel(unit)}${bucket.totalEnergyKwh !== null ? ` · ${formatNumber(bucket.totalEnergyKwh, 2)} kWh` : ''}`,
      widthPct: value !== null && value !== undefined ? Math.max(4, (value / maxValue) * 100) : 0,
    };
  });
});

const metaText = computed(() => {
  const excluded = props.report.tempConsumption.tripsExcluded;
  const included = props.report.tempConsumption.buckets.reduce(
    (sum, bucket) => sum + bucket.trips,
    0,
  );
  return `${included} 段已分桶${excluded > 0 ? ` · ${excluded} 段未纳入` : ''}`;
});
</script>

<template>
  <BaseCard class="c12" title="温度区间能耗" :meta="metaText">
    <template v-if="buckets.length > 0">
      <div class="temp-list">
        <div v-for="bucket in buckets" :key="bucket.key" class="temp-row">
          <div class="temp-hd">
            <b>{{ bucket.label }}</b>
            <small>{{ bucket.metaText }}</small>
            <em>{{ bucket.valueText }}</em>
          </div>
          <div class="track">
            <div class="bar" :style="{ width: `${bucket.widthPct}%` }" />
          </div>
        </div>
      </div>
      <p class="mini-note">
        口径同 energy.consumption：按行程净耗电（positions.power 梯形积分）÷
        里程，按车外温度均值分桶；仅统计里程 ≥ 0.1 km 且车外温度有效的行程。低温通常抬高能耗。
      </p>
    </template>
    <BaseEmptyBox v-else title="本期暂无温度分桶数据">
      需要同时具备车外温度与有效功率采样的行程才能按温度区间统计能耗。
    </BaseEmptyBox>
  </BaseCard>
</template>

<style scoped>
.temp-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.temp-hd {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 7px;
}
.temp-hd b {
  flex: 0 0 auto;
  font-size: 13px;
  font-weight: 600;
  min-width: 88px;
}
.temp-hd small {
  flex: 1;
  font-size: 11.5px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.temp-hd em {
  flex: 0 0 auto;
  font-style: normal;
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.temp-row .track {
  height: 8px;
  border-radius: 99px;
  background: var(--inset-2);
  overflow: hidden;
}
.temp-row .bar {
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, var(--blue), var(--accent));
  transition: width 0.5s var(--ease);
}
</style>
