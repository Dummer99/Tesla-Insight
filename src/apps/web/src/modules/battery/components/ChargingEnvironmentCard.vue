<script setup lang="ts">
import { computed } from 'vue';
import type { BatteryOverviewResponse } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { temperatureUnitLabel, toDisplayTemperature } from '../../../utils/units';

const props = defineProps<{ overview: BatteryOverviewResponse }>();
const appStore = useAppStore();

const habits = computed(() => props.overview.habits);

const rows = computed(() => {
  const dcShare =
    habits.value.dcCount + habits.value.acCount > 0
      ? `${formatNumber((habits.value.dcCount / (habits.value.dcCount + habits.value.acCount)) * 100, 0)}%`
      : DASH;
  const temp =
    habits.value.outsideTempAvgC !== null
      ? `${formatNumber(toDisplayTemperature(habits.value.outsideTempAvgC, appStore.temperatureUnit), 1)} ${temperatureUnitLabel(appStore.temperatureUnit)}`
      : DASH;
  return [
    { label: '平均车外温度', value: temp },
    { label: '充电总次数', value: `${habits.value.totalCharges} 次` },
    {
      label: '已完成 / 进行中',
      value: `${habits.value.completedCharges} / ${habits.value.ongoingCharges}`,
    },
    { label: '直流快充占比', value: dcShare },
  ];
});
</script>

<template>
  <BaseCard class="c4" title="充电环境" meta="全部充电">
    <BaseRows :items="rows" />
    <p class="mini-note">
      数据来自 charging_processes / charges（只读）；快充占比 = 直流次数 ÷（直流 + 交流）。
      未闭环的进行中充电不计入时长与交流统计。
    </p>
  </BaseCard>
</template>
