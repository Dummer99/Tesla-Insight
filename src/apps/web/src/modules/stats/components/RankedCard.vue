<script setup lang="ts">
import type { StatsReportRankedDrive } from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatClock, formatMonthDay } from '../../../utils/time';
import {
  consumptionUnitLabel,
  distanceUnitLabel,
  toDisplayConsumption,
  toDisplayDistance,
} from '../../../utils/units';

defineProps<{ ranked: ReadonlyArray<StatsReportRankedDrive> }>();
const emit = defineEmits<{ (event: 'open', driveId: number): void }>();
const appStore = useAppStore();

function consumptionText(value: number): string {
  return formatNumber(toDisplayConsumption(value, appStore.distanceUnit), 0);
}
function distanceText(km: number): string {
  return formatNumber(toDisplayDistance(km, appStore.distanceUnit), 1);
}
</script>

<template>
  <BaseCard class="c5" title="能耗之最" meta="本期有效行程">
    <BaseEmptyBox v-if="ranked.length === 0" title="本期暂无有效行程">
      需要距离 ≥ 0.1 km 且采样完整的行程才能参与排名。
    </BaseEmptyBox>
    <template v-else>
      <button
        v-for="item in ranked"
        :key="`${item.role}-${item.driveId}`"
        type="button"
        class="trip"
        @click="emit('open', item.driveId)"
      >
        <span class="t" :style="{ color: item.role === 'best' ? 'var(--green)' : 'var(--amber)' }">
          {{ item.role === 'best' ? '最佳' : '最差' }}
        </span>
        <span class="route">
          <b>
            {{ item.startAddress ?? '未知起点' }}
            <AppIcon name="arrow-r" />
            {{ item.endAddress ?? '未知终点' }}
          </b>
          <small>
            {{ formatMonthDay(item.startDate) }} {{ formatClock(item.startDate) }} ·
            {{ distanceText(item.distanceKm) }} {{ distanceUnitLabel(appStore.distanceUnit) }} ·
            {{ item.durationMin ?? DASH }} 分钟
          </small>
        </span>
        <span class="kpi">
          <b>
            {{ consumptionText(item.consumptionWhKm)
            }}<span>{{ consumptionUnitLabel(appStore.distanceUnit) }}</span>
          </b>
          <small>查看详情</small>
        </span>
      </button>
    </template>
  </BaseCard>
</template>
