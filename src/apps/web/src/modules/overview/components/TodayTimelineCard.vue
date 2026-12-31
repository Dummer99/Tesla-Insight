<script setup lang="ts">
import { computed } from 'vue';
import type { OverviewResponse } from '@tesla-insight/shared';
import TimelineBar from '../../../components/charts/TimelineBar.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import { useAppStore } from '../../../stores/app.store';
import { formatNumber } from '../../../utils/format';
import { formatClock } from '../../../utils/time';
import { distanceUnitLabel, toDisplayDistance } from '../../../utils/units';

const props = defineProps<{ overview: OverviewResponse }>();
const appStore = useAppStore();

const rows = computed(() => {
  const today = props.overview.today;
  const unit = distanceUnitLabel(appStore.distanceUnit);
  return [
    {
      label: '今日行驶',
      value: `${formatNumber(toDisplayDistance(today.km, appStore.distanceUnit), 1)} ${unit} · ${today.minutes} min`,
    },
    { label: '今日充电', value: `${formatNumber(today.chargedKwh, 2)} kWh` },
    {
      label: '今日费用',
      value: today.costYuan !== null ? `¥ ${formatNumber(today.costYuan, 2)}` : '未配置电价',
      tone: today.costYuan !== null ? ('default' as const) : ('dim' as const),
    },
  ];
});

const meta = computed(() => `更新于 ${formatClock(props.overview.generatedAt)}`);
</script>

<template>
  <div class="card tl-card c4">
    <div class="card-hd">
      <h3>今日状态</h3>
      <span class="card-meta">{{ meta }}</span>
    </div>
    <TimelineBar :segments="overview.statusTimeline" />
    <div class="tl-legend">
      <span><i style="background: var(--accent)" />行驶</span>
      <span><i style="background: var(--green)" />充电</span>
      <span><i style="background: var(--tl-on)" />在线</span>
      <span><i style="background: var(--tl-off)" />离线</span>
    </div>
    <BaseRows :items="rows" />
  </div>
</template>
