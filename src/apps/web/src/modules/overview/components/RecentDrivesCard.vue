<script setup lang="ts">
import type { DriveListItem } from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatClock } from '../../../utils/time';
import {
  consumptionUnitLabel,
  distanceUnitLabel,
  speedUnitLabel,
  toDisplayConsumption,
  toDisplayDistance,
  toDisplaySpeed,
} from '../../../utils/units';

defineProps<{ drives: ReadonlyArray<DriveListItem> }>();
const emit = defineEmits<{ (event: 'open', driveId: number): void; (event: 'all'): void }>();
const appStore = useAppStore();

function distanceText(km: number | null): string {
  if (km === null) return DASH;
  return formatNumber(toDisplayDistance(km, appStore.distanceUnit), 1);
}
function speedText(kmh: number | null): string {
  if (kmh === null) return DASH;
  return formatNumber(toDisplaySpeed(kmh, appStore.distanceUnit), 0);
}
function consumptionText(value: number | null): string {
  if (value === null) return DASH;
  return formatNumber(toDisplayConsumption(value, appStore.distanceUnit), 0);
}
</script>

<template>
  <BaseCard class="c7" title="最近行程" link-text="查看全部" @link="emit('all')">
    <BaseEmptyBox v-if="drives.length === 0" title="近 14 天还没有行程">
      连接 TeslaMate 并完成首次同步后，这里会显示最近行程。
    </BaseEmptyBox>
    <button
      v-for="drive in drives"
      v-else
      :key="drive.id"
      type="button"
      class="trip"
      @click="emit('open', drive.id)"
    >
      <span class="t">{{ formatClock(drive.startDate) }}</span>
      <span class="route">
        <b>
          {{ drive.startAddress ?? '未知起点' }}
          <AppIcon name="arrow-r" />
          {{ drive.endAddress ?? '未知终点' }}
        </b>
        <small>
          {{ distanceText(drive.distanceKm) }} {{ distanceUnitLabel(appStore.distanceUnit) }} ·
          {{ drive.durationMin ?? DASH }} 分钟 · 最高 {{ speedText(drive.speedMaxKmh) }}
          {{ speedUnitLabel(appStore.distanceUnit) }}
        </small>
      </span>
      <span class="kpi">
        <b
          >{{ consumptionText(drive.consumptionWhKm)
          }}<span>{{ consumptionUnitLabel(appStore.distanceUnit) }}</span></b
        >
        <small>{{
          drive.energyKwh !== null ? `${formatNumber(drive.energyKwh, 2)} kWh` : DASH
        }}</small>
      </span>
    </button>
  </BaseCard>
</template>
