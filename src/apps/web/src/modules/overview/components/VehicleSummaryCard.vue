<script setup lang="ts">
import { computed } from 'vue';
import type { CarStatusResponse, CarSummary } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatClock } from '../../../utils/time';
import { distanceUnitLabel, toDisplayDistance } from '../../../utils/units';

const props = defineProps<{
  car: CarSummary | null;
  status: CarStatusResponse | null;
}>();
const emit = defineEmits<{ (event: 'open'): void }>();
const appStore = useAppStore();

const rows = computed(() => {
  const current = props.car;
  const latest = props.status?.latestPosition;
  const unit = distanceUnitLabel(appStore.distanceUnit);
  const model = current
    ? [
        current.model ? `Model ${current.model}` : null,
        current.marketingName ?? current.trimBadging,
      ]
        .filter(Boolean)
        .join(' ')
    : DASH;
  return [
    { label: '车型', value: model || DASH },
    { label: 'VIN', value: current?.vinMasked ?? DASH },
    { label: '车机版本', value: props.status?.latestUpdateVersion ?? DASH },
    {
      label: '累计里程',
      value:
        current?.odometerKm !== null && current?.odometerKm !== undefined
          ? `${formatNumber(Math.round(toDisplayDistance(current.odometerKm, appStore.distanceUnit)))} ${unit}`
          : DASH,
    },
    {
      label: '最后采样',
      value: latest ? formatClock(latest.date) : DASH,
    },
  ];
});
</script>

<template>
  <BaseCard class="c5 hoverable" title="车辆" link-text="详情" @link="emit('open')">
    <div @click="emit('open')">
      <BaseRows :items="rows" />
    </div>
  </BaseCard>
</template>
