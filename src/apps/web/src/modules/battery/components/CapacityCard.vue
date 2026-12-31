<script setup lang="ts">
import { computed } from 'vue';
import type { BatteryOverviewResponse } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatMonthDay } from '../../../utils/time';
import { distanceUnitLabel, toDisplayDistance } from '../../../utils/units';

const props = defineProps<{ overview: BatteryOverviewResponse }>();
const appStore = useAppStore();

const capacity = computed(() => props.overview.capacity);
const unit = computed(() => distanceUnitLabel(appStore.distanceUnit));

const latestRatedText = computed(() => {
  const rated = props.overview.soh.latestRatedRangeKm;
  if (rated === null) return DASH;
  return `${formatNumber(toDisplayDistance(rated, appStore.distanceUnit), 1)} ${unit.value}`;
});

const samples = computed(() =>
  [...capacity.value.samples].reverse().map((sample) => ({
    id: sample.chargingProcessId,
    label: `${formatMonthDay(sample.endedAt)} · ${formatNumber(sample.addedKwh, 2)} kWh / +${sample.deltaSocPct}%`,
    value: `${formatNumber(sample.capacityKwh, 1)} kWh`,
  })),
);
</script>

<template>
  <BaseCard class="c7" title="容量估算" meta="ΔkWh ÷ ΔSOC">
    <div
      class="detail-metrics"
      style="
        grid-template-columns: repeat(3, minmax(0, 1fr));
        margin-top: 0;
        border-top: 0;
        padding-top: 0;
      "
    >
      <div>
        <label>最近估算</label>
        <b>
          {{ capacity.latestKwh !== null ? formatNumber(capacity.latestKwh, 1) : DASH
          }}<span>kWh</span>
        </b>
      </div>
      <div>
        <label>平均估算</label>
        <b>
          {{ capacity.averageKwh !== null ? formatNumber(capacity.averageKwh, 1) : DASH
          }}<span>kWh</span>
        </b>
      </div>
      <div>
        <label>满充续航</label>
        <b>{{ latestRatedText }}</b>
      </div>
    </div>

    <div v-if="samples.length > 0" class="rows" style="margin-top: 16px">
      <div v-for="sample in samples" :key="sample.id" class="row">
        <span>{{ sample.label }}</span>
        <b>{{ sample.value }}</b>
      </div>
    </div>
    <BaseEmptyBox v-else title="暂无容量样本" style="margin-top: 16px">
      仅统计 ΔSOC ≥ 30% 的已完成充电（避免小补电带来的 SOC 取整误差）。
    </BaseEmptyBox>

    <p class="mini-note">
      容量估算随 SOC 精度波动 ±3%，仅取 ΔSOC ≥ 30%
      的充电样本，建议取多次均值看趋势，不作为衰减结论。
    </p>
  </BaseCard>
</template>
