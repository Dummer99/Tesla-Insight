<script setup lang="ts">
import { computed } from 'vue';
import type { StatsReportResponse } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import type { RowItem } from '../../../components/base/base.types';
import { DASH, formatNumber } from '../../../utils/format';

const props = defineProps<{ report: StatsReportResponse }>();

const rows = computed<RowItem[]>(() => {
  const { cost, carbon, charge, fuelEquivalent: fuel } = props.report;
  const costValue =
    cost.totalCostYuan !== null
      ? `¥ ${formatNumber(cost.totalCostYuan, 2)}${cost.note === 'PARTIAL' ? ' *' : ''}`
      : '未配置电价';
  return [
    {
      label: '充电次数 / 电量',
      value: `${charge.count} 次 / ${formatNumber(charge.energyAddedKwh, 2)} kWh`,
    },
    {
      label: '已计费 / 未计费',
      value: `${cost.pricedCharges} / ${cost.unpricedCharges} 次`,
      tone: cost.unpricedCharges > 0 ? ('amber' as const) : ('default' as const),
    },
    {
      label: '实际电费',
      value: costValue,
      tone: cost.totalCostYuan === null ? ('dim' as const) : ('default' as const),
    },
    {
      label: '每公里成本',
      value: cost.costPerKm !== null ? `¥ ${formatNumber(cost.costPerKm, 2)}/km` : DASH,
      tone: cost.costPerKm === null ? ('dim' as const) : ('default' as const),
    },
    {
      label: '等效油费（同里程）',
      value: fuel.fuelCostYuan !== null ? `¥ ${formatNumber(fuel.fuelCostYuan, 2)}` : DASH,
      tone: fuel.fuelCostYuan === null ? ('dim' as const) : ('default' as const),
    },
    {
      label: '预计节省（油费 − 电费）',
      value: fuel.savingYuan !== null ? `¥ ${formatNumber(fuel.savingYuan, 2)}` : DASH,
      tone:
        fuel.savingYuan === null
          ? ('dim' as const)
          : fuel.savingYuan >= 0
            ? ('green' as const)
            : ('amber' as const),
    },
    {
      label: '碳减排估算',
      value: carbon.kg !== null ? `${formatNumber(carbon.kg, 1)} kg CO₂` : DASH,
    },
  ];
});

const noteText = computed(() => {
  const { cost } = props.report;
  if (cost.note === 'RATE_NOT_CONFIGURED') {
    return '本期没有任何费用来源（分时电价 / 围栏电价 / 手工覆盖均未配置），金额不显示为 0；可在充电详情手工填写费用。';
  }
  if (cost.note === 'PARTIAL') {
    return '部分充电未配置费用来源（* 仅汇总已计费部分）；碳减排按 0.192 kg CO₂/km 估算。';
  }
  return `费用来源优先级：手工覆盖 > TeslaMate 覆盖 > 应用分时电价 > TeslaMate 分时电价 > TeslaMate 原生费用；油费等效按 ${props.report.fuelEquivalent.fuelConsumptionLPer100Km} L/100km × ${props.report.fuelEquivalent.fuelPriceYuanPerL} 元/L 估算（电费未配置时节省为 —）；碳减排按 0.192 kg CO₂/km 估算。`;
});
</script>

<template>
  <BaseCard class="c4" title="成本分析" meta="本期">
    <BaseRows :items="rows" />
    <p class="mini-note">{{ noteText }}</p>
  </BaseCard>
</template>
