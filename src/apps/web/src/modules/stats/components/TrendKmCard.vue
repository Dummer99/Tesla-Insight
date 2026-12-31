<script setup lang="ts">
import { computed } from 'vue';
import type { StatsTrendPoint, TrendGranularity } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import BarChart from '../../../components/charts/BarChart.vue';
import { useAppStore } from '../../../stores/app.store';
import { formatNumber } from '../../../utils/format';
import { distanceUnitLabel, toDisplayDistance } from '../../../utils/units';

const props = withDefaults(
  defineProps<{ points: ReadonlyArray<StatsTrendPoint>; granularity?: TrendGranularity }>(),
  { granularity: 'day' },
);
const appStore = useAppStore();

const values = computed(() =>
  props.points.map((point) => toDisplayDistance(point.km, appStore.distanceUnit)),
);
const labels = computed(() =>
  props.points.map((point) => {
    if (props.granularity === 'month') return point.bucket.slice(2).replace('-', '/');
    return point.bucket.slice(5).replace('-', '/');
  }),
);
const unit = computed(() => distanceUnitLabel(appStore.distanceUnit));
const total = computed(() => values.value.reduce((sum, value) => sum + value, 0));
const activeBuckets = computed(() => values.value.filter((value) => value > 0).length);
const granularityLabel = computed(() =>
  props.granularity === 'week' ? '周' : props.granularity === 'month' ? '月' : '日',
);
</script>

<template>
  <BaseCard
    class="c8"
    title="里程趋势"
    :meta="`${formatNumber(total, 1)} ${unit} · ${activeBuckets} 个${granularityLabel}有行程`"
  >
    <BarChart
      :values="values"
      :labels="labels"
      :unit="unit"
      :height="200"
      color="accent"
      :precision="1"
      empty-title="本期暂无里程数据"
    />
    <div class="legend">
      <span><i style="background: var(--accent)" />{{ granularityLabel }}里程</span>
      <span class="right">按 Asia/Shanghai 自然{{ granularityLabel }}切分</span>
    </div>
  </BaseCard>
</template>
