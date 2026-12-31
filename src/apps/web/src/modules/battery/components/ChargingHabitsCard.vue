<script setup lang="ts">
import { computed } from 'vue';
import type { BatteryOverviewResponse } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import { DASH, formatNumber } from '../../../utils/format';

const props = defineProps<{ overview: BatteryOverviewResponse }>();

const habits = computed(() => props.overview.habits);
const totalWithType = computed(() => habits.value.dcCount + habits.value.acCount);
const dcSharePct = computed(() =>
  totalWithType.value > 0 ? Math.round((habits.value.dcCount / totalWithType.value) * 100) : 0,
);
const DONUT_RADIUS = 38;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;
const dcDash = computed(() => (dcSharePct.value / 100) * DONUT_CIRCUMFERENCE);

const habitScore = computed(() => props.overview.habitScore);

const scoreTone = computed<'default' | 'dim' | 'green' | 'amber' | 'red'>(() => {
  const value = habitScore.value.value;
  if (value === null) return 'dim';
  if (value >= 80) return 'green';
  if (value >= 60) return 'amber';
  return 'red';
});

const rows = computed(() => [
  {
    label: '习惯评分（charging.habit_score）',
    value: habitScore.value.value !== null ? `${habitScore.value.value} 分` : DASH,
    tone: scoreTone.value,
  },
  {
    label: '低电量充电占比（起点 < 20%）',
    value:
      habitScore.value.lowSocRatioPct !== null
        ? `${formatNumber(habitScore.value.lowSocRatioPct, 1)}%`
        : DASH,
    tone: habitScore.value.lowSocRatioPct !== null ? ('default' as const) : ('dim' as const),
  },
  {
    label: '直流快充占比',
    value:
      habitScore.value.dcRatioPct !== null
        ? `${formatNumber(habitScore.value.dcRatioPct, 1)}%`
        : DASH,
    tone: habitScore.value.dcRatioPct !== null ? ('default' as const) : ('dim' as const),
  },
  { label: '充至 100%（≥95%）', value: `${habits.value.fullChargeCount} 次` },
  { label: '低电量（< 20%）', value: `${habits.value.lowSocCount} 次` },
  {
    label: '进行中充电',
    value: `${habits.value.ongoingCharges} 次`,
    tone: habits.value.ongoingCharges > 0 ? ('amber' as const) : ('dim' as const),
  },
]);
</script>

<template>
  <BaseCard
    class="c4"
    title="充电习惯"
    :meta="
      habitScore.value !== null
        ? `${habits.totalCharges} 次充电 · 评分 ${habitScore.value}`
        : `${habits.totalCharges} 次充电`
    "
  >
    <div class="donut-row">
      <div class="donut">
        <svg viewBox="0 0 96 96" aria-hidden="true">
          <circle
            cx="48"
            cy="48"
            :r="DONUT_RADIUS"
            fill="none"
            style="stroke: var(--inset-2)"
            stroke-width="10"
          />
          <circle
            cx="48"
            cy="48"
            :r="DONUT_RADIUS"
            fill="none"
            style="stroke: var(--blue)"
            stroke-width="10"
            :stroke-dasharray="`${dcDash} ${DONUT_CIRCUMFERENCE}`"
            stroke-linecap="round"
          />
        </svg>
        <div class="donut-center">
          <div>
            <b>{{ dcSharePct }}%</b>
            <small>DC</small>
          </div>
        </div>
      </div>
      <div class="donut-legend">
        直流快充 <b>{{ habits.dcCount }} 次</b><br />
        交流家充 <b>{{ habits.acCount }} 次</b><br />
        平均时长
        <b>{{
          habits.avgDurationMin !== null ? `${formatNumber(habits.avgDurationMin, 0)} min` : DASH
        }}</b>
      </div>
    </div>
    <BaseRows :items="rows" style="margin-top: 16px" />
    <p class="mini-note">
      习惯评分 = 100 − 低电量(&lt; 20%)充电占比 × 40 − 直流快充占比 × 20（下限
      0，四舍五入）；仅统计已完成充电，无已完成充电时不评分（不伪造 100 分）。
    </p>
  </BaseCard>
</template>
