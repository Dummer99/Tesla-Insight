<script setup lang="ts">
import { computed } from 'vue';
import type { BatteryOverviewResponse } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import BatteryBar from '../../../components/base/BatteryBar.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { distanceUnitLabel, toDisplayDistance } from '../../../utils/units';

const props = defineProps<{ overview: BatteryOverviewResponse }>();
const appStore = useAppStore();

const achievement = computed(() => props.overview.rangeAchievement);
const unit = computed(() => distanceUnitLabel(appStore.distanceUnit));
const ratioPct = computed(() =>
  achievement.value.value !== null ? achievement.value.value * 100 : null,
);

const rows = computed(() => [
  {
    label: '实际行驶',
    value: `${formatNumber(toDisplayDistance(achievement.value.actualKm, appStore.distanceUnit), 1)} ${unit.value}`,
  },
  {
    label: '表显减少',
    value: `${formatNumber(toDisplayDistance(achievement.value.ratedDropKm, appStore.distanceUnit), 1)} ${unit.value}`,
  },
  {
    label: '达成率',
    value: ratioPct.value !== null ? `${formatNumber(ratioPct.value, 1)}%` : DASH,
    tone:
      ratioPct.value !== null && ratioPct.value < 80 ? ('amber' as const) : ('default' as const),
  },
]);
</script>

<template>
  <BaseCard class="c4" title="续航达成" meta="全部行程">
    <BaseRows :items="rows" />
    <div v-if="ratioPct !== null" style="margin-top: 16px">
      <BatteryBar :percent="Math.min(100, ratioPct)" />
    </div>
    <p class="mini-note">
      达成率 = Σ实际里程 ÷ Σ表显续航下降（{{ achievement.tripsUsed }} 段有效，{{
        achievement.tripsExcluded
      }}
      段因续航字段缺失或未下降被剔除）。冬季 70–75% 属正常区间。
    </p>
  </BaseCard>
</template>
