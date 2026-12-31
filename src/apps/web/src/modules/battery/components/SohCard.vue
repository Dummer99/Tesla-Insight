<script setup lang="ts">
import { computed } from 'vue';
import type { BatteryOverviewResponse } from '@tesla-insight/shared';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import CurveChart from '../../../components/charts/CurveChart.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { distanceUnitLabel, toDisplayDistance } from '../../../utils/units';

const props = defineProps<{
  overview: BatteryOverviewResponse;
  capturing: boolean;
}>();

const emit = defineEmits<{ (event: 'capture'): void; (event: 'edit-profile'): void }>();
const appStore = useAppStore();

const soh = computed(() => props.overview.soh);
const unit = computed(() => distanceUnitLabel(appStore.distanceUnit));
const nominalText = computed(() =>
  soh.value.nominalRangeKm !== null
    ? formatNumber(toDisplayDistance(soh.value.nominalRangeKm, appStore.distanceUnit), 1)
    : DASH,
);
const latestRatedText = computed(() =>
  soh.value.latestRatedRangeKm !== null
    ? formatNumber(toDisplayDistance(soh.value.latestRatedRangeKm, appStore.distanceUnit), 1)
    : DASH,
);

const chartSeries = computed(() => [
  { values: soh.value.series.map((point) => point.sohPct), color: 'accent' as const, area: true },
]);
const chartLabels = computed(() => soh.value.series.map((_, index) => `第 ${index + 1} 次`));

const confidenceTag = computed(() => {
  if (soh.value.value === null) return { text: '待采集', tone: 'warn' as const };
  return soh.value.dataReady
    ? { text: '样本充足', tone: 'default' as const }
    : { text: '置信度低', tone: 'warn' as const };
});

const emptyTitle = computed(() => {
  if (soh.value.reason === 'NOMINAL_RANGE_NOT_CONFIGURED') return '尚未配置标称续航';
  return '暂无满充样本';
});
const emptyText = computed(() => {
  if (soh.value.reason === 'NOMINAL_RANGE_NOT_CONFIGURED') {
    return 'SOH = 满充表显续航 ÷ 新商标称续航。请在「标称参数」中填写标称额定续航后查看健康度。';
  }
  return '需要充电结束且 SOC ≥ 95% 的满充样本。完成一次满充后会自动落快照。';
});
</script>

<template>
  <BaseCard class="c5" title="电池健康 SOH" :meta="`样本 ${soh.sampleCount} 次`">
    <div class="rc-value">
      <b style="font-size: 46px">{{ soh.value !== null ? formatNumber(soh.value, 1) : DASH }}</b>
      <span>%</span>
      <BaseTag :tone="confidenceTag.tone" style="margin-left: auto">{{
        confidenceTag.text
      }}</BaseTag>
    </div>
    <p class="rc-meta">
      满充表显 {{ latestRatedText }} {{ unit }} ÷ 标称 {{ nominalText }}
      {{ unit }}（可在「标称参数」中修改）
    </p>

    <BaseEmptyBox v-if="soh.reason !== null" :title="emptyTitle" style="margin-top: 16px">
      {{ emptyText }}
    </BaseEmptyBox>
    <CurveChart
      v-else
      :series="chartSeries"
      :x-labels="chartLabels"
      unit="%"
      :precision="1"
      :height="128"
      style="margin-top: 16px"
      empty-title="暂无 SOH 采样"
      empty-text="完成一次 SOC ≥ 95% 的充电后会自动记录快照。"
    />

    <div class="legend">
      <span><i style="background: var(--accent)" />{{ soh.sampleCount }} 次满充采样</span>
      <span v-if="!soh.dataReady">≥ {{ soh.minSamples }} 次才建议参考趋势</span>
    </div>
    <p class="mini-note">
      后台每 10 分钟幂等扫描已完成的充电过程并落快照（app.battery_snapshots）；续航字段稀疏（约 2.9%
      采样含 rated_battery_range_km），因此只在充电结束时取值。SOH 为样本反推，非 BMS
      原始精度（±2%）。
    </p>

    <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px">
      <BaseButton size="small" icon="refresh" :disabled="capturing" @click="emit('capture')">
        {{ capturing ? '采集中…' : '立即采集' }}
      </BaseButton>
      <BaseButton size="small" icon="sliders" @click="emit('edit-profile')">标称参数</BaseButton>
    </div>
  </BaseCard>
</template>
