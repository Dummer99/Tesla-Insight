<script setup lang="ts">
import { computed } from 'vue';
import type { CarStatusResponse, OverviewResponse } from '@tesla-insight/shared';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import SocRing from '../../../components/base/SocRing.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatClock, formatDateTime } from '../../../utils/time';
import {
  distanceUnitLabel,
  temperatureUnitLabel,
  toDisplayDistance,
  toDisplayTemperature,
} from '../../../utils/units';

const props = defineProps<{
  status: CarStatusResponse | null;
  overview: OverviewResponse | null;
}>();

defineEmits<{ (event: 'refresh'): void; (event: 'climate'): void; (event: 'location'): void }>();

const appStore = useAppStore();
const latest = computed(() => props.status?.latestPosition ?? null);

const batteryPercent = computed(() =>
  latest.value?.batteryLevel === null || latest.value?.batteryLevel === undefined
    ? 0
    : latest.value.batteryLevel,
);
const batteryKnown = computed(() => latest.value?.batteryLevel !== null && latest.value !== null);

const rangeKm = computed(
  () =>
    latest.value?.ratedRangeKm ?? latest.value?.estRangeKm ?? latest.value?.idealRangeKm ?? null,
);
const rangeValue = computed(() =>
  rangeKm.value === null
    ? DASH
    : formatNumber(toDisplayDistance(rangeKm.value, appStore.distanceUnit), 1),
);

const heroMeta = computed(() => {
  if (!latest.value) return '等待位置采样 · 暂无最新状态';
  const kind = latest.value.ratedRangeKm !== null ? '额定续航' : '估算续航';
  return `${kind} · ${formatDateTime(latest.value.date)} 采样`;
});

const temperatureText = computed(() => {
  if (latest.value?.outsideTempC === null || latest.value?.outsideTempC === undefined) return null;
  const value = toDisplayTemperature(latest.value.outsideTempC, appStore.temperatureUnit);
  return `车外 ${formatNumber(value, 1)} ${temperatureUnitLabel(appStore.temperatureUnit)}`;
});

const locationText = computed(() => {
  const lastDrive = props.overview?.recentDrives[0];
  if (lastDrive?.endAddress) return `上次终点 · ${lastDrive.endAddress}`;
  if (latest.value)
    return `${latest.value.latitude.toFixed(4)}, ${latest.value.longitude.toFixed(4)}`;
  return null;
});

const stats = computed(() => {
  const unit = distanceUnitLabel(appStore.distanceUnit);
  const format = (km: number | undefined): string =>
    km === undefined ? DASH : formatNumber(toDisplayDistance(km, appStore.distanceUnit), 1);
  return [
    { label: '今日里程', value: format(props.overview?.today.km), unit },
    { label: '近 7 日', value: format(props.overview?.last7d.km), unit },
    { label: '近 14 日', value: format(props.overview?.last14d.km), unit },
  ];
});
</script>

<template>
  <div class="card hero c8">
    <div class="hero-top">
      <SocRing :percent="batteryPercent" />
      <div class="hero-main">
        <div class="hero-value">
          {{ rangeValue }}<small>{{ distanceUnitLabel(appStore.distanceUnit) }}</small>
        </div>
        <p class="hero-meta">{{ heroMeta }}</p>
        <div class="tag-row">
          <BaseTag v-if="status?.stale" tone="warn">上游不可用 · 最后已知状态</BaseTag>
          <BaseTag v-else-if="latest">最后采样 {{ formatClock(latest.date) }}</BaseTag>
          <BaseTag v-else tone="plain">暂无采样</BaseTag>
          <BaseTag v-if="temperatureText" tone="plain" icon="thermo">{{ temperatureText }}</BaseTag>
          <BaseTag v-if="locationText" tone="plain" icon="pin">{{ locationText }}</BaseTag>
          <BaseTag v-if="!batteryKnown" tone="plain">电量未知</BaseTag>
        </div>
      </div>
    </div>
    <div class="hero-foot">
      <div class="hero-stats">
        <div v-for="item in stats" :key="item.label">
          <label>{{ item.label }}</label>
          <strong
            >{{ item.value }}<span>{{ item.unit }}</span></strong
          >
        </div>
      </div>
      <div class="hero-actions">
        <BaseButton variant="primary" icon="refresh" @click="$emit('refresh')">刷新状态</BaseButton>
        <BaseButton icon="wind" @click="$emit('climate')">开启空调</BaseButton>
        <BaseButton variant="ghost" icon="pin" @click="$emit('location')">车辆位置</BaseButton>
      </div>
    </div>
  </div>
</template>
