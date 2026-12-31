<script setup lang="ts">
import { computed } from 'vue';
import type { ChargeListItem } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import BatteryBar from '../../../components/base/BatteryBar.vue';
import { DASH, formatNumber } from '../../../utils/format';
import { formatShortRange } from '../../../utils/time';

const props = defineProps<{ charge: ChargeListItem | null }>();
const emit = defineEmits<{ (event: 'open'): void }>();

const energyText = computed(() =>
  props.charge?.energyAddedKwh === null || props.charge?.energyAddedKwh === undefined
    ? DASH
    : formatNumber(props.charge.energyAddedKwh, 2),
);

const typeText = computed(() => {
  const current = props.charge;
  if (!current) return '';
  const kind = current.isOngoing
    ? '进行中'
    : current.chargeType === 'dc'
      ? '直流'
      : current.chargeType === 'ac'
        ? '交流'
        : '未知类型';
  const power = current.peakPowerKw ?? current.avgPowerKw;
  return `${kind} · ${power !== null ? `${formatNumber(power, power >= 100 ? 0 : 1)} kW` : '功率未知'}`;
});

const barPercent = computed(() => {
  const current = props.charge;
  if (!current) return 0;
  return current.endBatteryLevel ?? current.startBatteryLevel ?? 0;
});

const rows = computed(() => {
  const current = props.charge;
  if (!current) return [];
  const costText =
    current.cost.amountYuan !== null
      ? `¥ ${formatNumber(current.cost.amountYuan, 2)}`
      : '未配置电价';
  return [
    {
      label: '充电时长',
      value: current.durationMin !== null ? `${current.durationMin} 分钟` : DASH,
    },
    {
      label: '充电费用',
      value: current.isOngoing ? '结算后可用' : costText,
      tone:
        current.cost.amountYuan === null || current.isOngoing
          ? ('dim' as const)
          : ('default' as const),
    },
    {
      label: '损耗估算',
      value: current.lossRatePct !== null ? `${formatNumber(current.lossRatePct, 1)}%` : DASH,
    },
  ];
});
</script>

<template>
  <BaseCard class="rc-card c4" title="最近充电" link-text="全部记录" @link="emit('open')">
    <BaseEmptyBox v-if="!charge" title="还没有充电记录">
      TeslaMate 检测到充电开始时会自动记录。
    </BaseEmptyBox>
    <template v-else>
      <div class="rc-value">
        <b>{{ energyText }}</b><span>kWh</span>
        <BaseTag :tone="charge.isOngoing ? 'live' : 'default'">{{ typeText }}</BaseTag>
      </div>
      <p class="rc-meta">
        {{ formatShortRange(charge.startDate, charge.endDate) }} ·
        {{ charge.addressLabel ?? '未知地点' }}
      </p>
      <div class="rc-bar">
        <div class="bar-labels">
          <span>{{
            charge.startBatteryLevel !== null ? `${charge.startBatteryLevel}%` : DASH
          }}</span>
          <span>{{ charge.endBatteryLevel !== null ? `${charge.endBatteryLevel}%` : DASH }}</span>
        </div>
        <BatteryBar :percent="barPercent" />
      </div>
      <BaseRows :items="rows" />
    </template>
  </BaseCard>
</template>
