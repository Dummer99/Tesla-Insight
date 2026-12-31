<script setup lang="ts">
import { computed } from 'vue';
import type { StatsReportState } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import type { RowItem } from '../../../components/base/base.types';
import { DASH, formatNumber } from '../../../utils/format';

const props = defineProps<{ state: StatsReportState }>();

const rows = computed<RowItem[]>(() => [
  {
    label: '在线率',
    value:
      props.state.onlineRatePct !== null ? `${formatNumber(props.state.onlineRatePct, 1)}%` : DASH,
  },
  { label: '在线时长', value: `${formatNumber(props.state.onlineHours, 1)} h` },
  { label: '停放时长（offline）', value: `${formatNumber(props.state.idleHours, 1)} h` },
  { label: '休眠时长（asleep）', value: `${formatNumber(props.state.asleepHours, 1)} h` },
]);

const noteText = computed(() =>
  props.state.note === 'ASLEEP_APPROX_OFFLINE'
    ? '本周期车辆状态区间中没有 asleep 记录（vehicle 常处于 online/offline）：停放时长以 offline 近似，在线率 = online 时长 ÷ 区间总时长。'
    : '在线率 = online 时长 ÷ 区间总时长；进行中的状态区间按当前时间截断。',
);
</script>

<template>
  <BaseCard class="c4" title="在线与停放" meta="车辆状态区间">
    <BaseRows :items="rows" />
    <p class="mini-note">{{ noteText }}</p>
  </BaseCard>
</template>
