<script setup lang="ts">
import { computed } from 'vue';
import type { StatsTrendPoint, TrendGranularity } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import CurveChart from '../../../components/charts/CurveChart.vue';
import { useAppStore } from '../../../stores/app.store';
import { formatNumber } from '../../../utils/format';
import {
  consumptionUnitLabel,
  temperatureUnitLabel,
  toDisplayConsumption,
  toDisplayTemperature,
} from '../../../utils/units';

const props = withDefaults(
  defineProps<{ points: ReadonlyArray<StatsTrendPoint>; granularity?: TrendGranularity }>(),
  { granularity: 'day' },
);
const appStore = useAppStore();

const values = computed(() =>
  props.points.map((point) =>
    point.consumptionWhKm === null
      ? null
      : toDisplayConsumption(point.consumptionWhKm, appStore.distanceUnit),
  ),
);
const labels = computed(() =>
  props.points.map((point) => {
    if (props.granularity === 'month') return point.bucket.slice(2).replace('-', '/');
    return point.bucket.slice(5).replace('-', '/');
  }),
);
const unit = computed(() => consumptionUnitLabel(appStore.distanceUnit));
const granularityLabel = computed(() =>
  props.granularity === 'week' ? '周' : props.granularity === 'month' ? '月' : '日',
);

const avgTempText = computed(() => {
  const temps = props.points
    .map((point) => point.avgTempC)
    .filter((value): value is number => value !== null);
  if (temps.length === 0) return '—';
  const avg = temps.reduce((sum, value) => sum + value, 0) / temps.length;
  return `${formatNumber(toDisplayTemperature(avg, appStore.temperatureUnit), 1)} ${temperatureUnitLabel(appStore.temperatureUnit)}`;
});
</script>

<template>
  <BaseCard class="c4" title="能耗趋势" :meta="`日均温 ${avgTempText}`">
    <CurveChart
      :series="[{ values, color: 'blue', area: true }]"
      :x-labels="labels"
      :unit="unit"
      :precision="0"
      :height="200"
      empty-title="本期暂无能耗数据"
      empty-text="需要至少两个有效周期的完整采样才能绘制能耗趋势。"
    />
    <div class="legend">
      <span><i style="background: var(--blue)" />{{ granularityLabel }}能耗</span>
      <span class="right">悬停查看</span>
    </div>
    <p class="mini-note">
      {{ granularityLabel }}能耗 = 该{{ granularityLabel }}行驶净耗电 ÷
      里程；低温、短途与空调会抬高能耗。无有效行程时留空不补零。
    </p>
  </BaseCard>
</template>
