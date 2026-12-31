<script setup lang="ts">
import { computed } from 'vue';
import BarChart from '../../../components/charts/BarChart.vue';
import { useAppStore } from '../../../stores/app.store';
import { formatNumber } from '../../../utils/format';
import { distanceUnitLabel, toDisplayDistance } from '../../../utils/units';

const props = defineProps<{ daily: ReadonlyArray<{ day: string; km: number }> }>();

const appStore = useAppStore();

const values = computed(() =>
  props.daily.map((item) => toDisplayDistance(item.km, appStore.distanceUnit)),
);
const labels = computed(() =>
  props.daily.map((item) => `${item.day.slice(5, 7)}/${item.day.slice(8, 10)}`),
);
const avg = computed(() => {
  if (values.value.length === 0) return null;
  return values.value.reduce((sum, value) => sum + value, 0) / values.value.length;
});
const unit = computed(() => distanceUnitLabel(appStore.distanceUnit));
const cardsMeta = computed(() =>
  avg.value === null ? '暂无数据' : `日均 ${formatNumber(avg.value, 1)} ${unit.value}`,
);
</script>

<template>
  <div class="card c8">
    <div class="card-hd">
      <h3>近 7 日行驶里程</h3>
      <span class="card-meta">{{ cardsMeta }}</span>
    </div>
    <BarChart
      :values="values"
      :labels="labels"
      :avg="avg"
      :unit="unit"
      :height="200"
      color="accent"
      :precision="1"
    />
    <div class="legend">
      <span><i style="background: var(--accent)" />单日里程</span>
      <span v-if="avg !== null">
        <i style="background: var(--text-3)" />日均线 {{ formatNumber(avg, 1) }}
      </span>
      <span class="right">悬停查看单日数值</span>
    </div>
  </div>
</template>
