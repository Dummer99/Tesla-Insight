<script setup lang="ts">
import { computed } from 'vue';
import type { ChargeDetail } from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import CurveChart from '../../../components/charts/CurveChart.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatDateTime, formatShortRange } from '../../../utils/time';
import { distanceUnitLabel, toDisplayDistance } from '../../../utils/units';

const props = defineProps<{
  detail: ChargeDetail | null;
  loading: boolean;
  open: boolean;
}>();

const emit = defineEmits<{
  (event: 'close'): void;
  (event: 'edit-cost'): void;
  (event: 'clear-cost'): void;
}>();
const appStore = useAppStore();

const TYPE_LABEL: Record<string, string> = { dc: '直流快充', ac: '交流家充', unknown: '未知类型' };
const SOURCE_LABEL: Record<string, string> = {
  override: '手工覆盖',
  teslamate_override: 'TeslaMate 覆盖',
  app_tou: '应用分时电价',
  tou: 'TeslaMate 分时电价',
  teslamate: 'TeslaMate 费用',
};

const typeLabel = computed(() => {
  const current = props.detail;
  if (!current) return '';
  if (current.isOngoing && current.chargeType === 'unknown') return '充电中';
  return TYPE_LABEL[current.chargeType] ?? '充电记录';
});

const detailTag = computed(() => {
  const current = props.detail;
  if (!current) return { text: '', tone: 'plain' as const };
  if (current.isOngoing) return { text: '进行中', tone: 'warn' as const };
  if (current.chargeType === 'dc') return { text: '直流快充', tone: 'info' as const };
  return { text: '交流家充', tone: 'default' as const };
});

const powerTag = computed(() => {
  const current = props.detail;
  if (!current) return '';
  if (current.isOngoing) return '充电中';
  if (current.peakPowerKw !== null) return `峰值 ${formatNumber(current.peakPowerKw, 0)} kW`;
  if (current.avgPowerKw !== null) return `平均 ${formatNumber(current.avgPowerKw, 1)} kW`;
  return '功率未知';
});

const series = computed(() => {
  const current = props.detail;
  if (!current) return [];
  return [
    {
      values: current.samples.map((sample) => sample.powerKw),
      color: 'green' as const,
      area: true,
    },
  ];
});

const xLabels = computed(() => {
  const current = props.detail;
  const samples = current?.samples ?? [];
  if (samples.length === 0) return [];
  return [0, 0.25, 0.5, 0.75, 1].map((fraction) => {
    const index = Math.min(samples.length - 1, Math.round(fraction * (samples.length - 1)));
    const level = samples[index]?.batteryLevel;
    return level !== null && level !== undefined ? `${level}%` : '';
  });
});

const rangeAddedText = computed(() => {
  const current = props.detail;
  if (!current || current.startRatedRangeKm === null || current.endRatedRangeKm === null) {
    return DASH;
  }
  const added = current.endRatedRangeKm - current.startRatedRangeKm;
  if (added <= 0) return DASH;
  const value = toDisplayDistance(added, appStore.distanceUnit);
  return `${formatNumber(value, 1)} ${distanceUnitLabel(appStore.distanceUnit)}`;
});

const durationText = computed(() => {
  const current = props.detail;
  if (!current || current.durationMin === null) return DASH;
  return `${current.durationMin} 分钟`;
});

const costText = computed(() => {
  const current = props.detail;
  if (!current) return '';
  if (current.cost.amountYuan === null) return '未配置电价';
  const source = current.cost.source ? (SOURCE_LABEL[current.cost.source] ?? '') : '';
  return `¥ ${formatNumber(current.cost.amountYuan, 2)}${source ? `（${source}）` : ''}`;
});

const costNoteText = computed(() => {
  const current = props.detail;
  if (!current) return '';
  const parts: string[] = [];
  if (current.costUnitPrice !== null)
    parts.push(`单价 ¥${formatNumber(current.costUnitPrice, 4)}/kWh`);
  if (current.costNote) parts.push(`备注：${current.costNote}`);
  return parts.join(' · ');
});

const socNote = computed(() => {
  const current = props.detail;
  if (!current) return '';
  return `SOC ${current.startBatteryLevel ?? DASH}% → ${current.endBatteryLevel ?? DASH}%`;
});
</script>

<template>
  <article class="card c7 detail-card" :class="{ open }">
    <div class="detail-mobile-hd">
      <button class="detail-back" type="button" aria-label="返回充电列表" @click="emit('close')">
        <AppIcon name="arrow-l" />
      </button>
      <h4>充电详情</h4>
      <BaseTag v-if="detail" :tone="detailTag.tone">{{ detailTag.text }}</BaseTag>
    </div>

    <div v-if="loading && !detail" class="rows">
      <div class="sk" style="height: 32px; margin-bottom: 14px" />
      <div class="sk" style="height: 190px; margin-bottom: 14px" />
      <div class="sk" style="height: 120px" />
    </div>

    <template v-else-if="detail">
      <div class="card-hd">
        <h3>充电功率曲线</h3>
        <span class="card-meta">{{ formatDateTime(detail.startDate) }} · {{ typeLabel }}</span>
      </div>
      <div class="rc-value" style="margin-bottom: 14px">
        <b>{{ detail.energyAddedKwh !== null ? formatNumber(detail.energyAddedKwh, 2) : DASH }}</b>
        <span>kWh</span>
        <BaseTag :tone="detail.isOngoing ? 'live' : 'default'">{{ powerTag }}</BaseTag>
      </div>
      <CurveChart
        :series="series"
        :x-labels="xLabels"
        unit="kW"
        :precision="1"
        :height="190"
        :empty-title="detail.isOngoing ? '该记录尚未结束' : '暂无充电采样'"
        :empty-text="
          detail.isOngoing
            ? '充电过程 end_date 为空（进行中），结束后会自动补全功率曲线与电量变化。'
            : '该充电过程没有明细采样数据。'
        "
      />
      <div class="legend">
        <span><i style="background: var(--green)" />充电功率 kW</span>
        <span class="right">{{ socNote }}</span>
      </div>

      <div class="grid" style="margin-top: 18px">
        <div class="c4">
          <div class="lbl">平均功率</div>
          <b class="dstat">
            {{ detail.avgPowerKw !== null ? `${formatNumber(detail.avgPowerKw, 1)} kW` : DASH }}
          </b>
        </div>
        <div class="c4">
          <div class="lbl">充入续航</div>
          <b class="dstat">{{ rangeAddedText }}</b>
        </div>
        <div class="c4">
          <div class="lbl">损耗估算</div>
          <b class="dstat">
            {{ detail.lossRatePct !== null ? `${formatNumber(detail.lossRatePct, 1)}%` : DASH }}
          </b>
        </div>
      </div>

      <div class="rows cg-rows">
        <div class="row">
          <span>充电地点</span>
          <b>{{ detail.addressLabel ?? '未知地点' }}</b>
        </div>
        <div class="row">
          <span>充电时段</span>
          <b>{{ formatShortRange(detail.startDate, detail.endDate) }} · {{ durationText }}</b>
        </div>
        <div class="row">
          <span>充电类型</span>
          <b>{{ typeLabel }} · {{ powerTag }}</b>
        </div>
        <div class="row">
          <span>充电费用</span>
          <b :class="{ dim: detail.cost.amountYuan === null }">{{ costText }}</b>
        </div>
        <template v-if="detail.touBreakdown && detail.touBreakdown.length > 0">
          <div v-for="segment in detail.touBreakdown" :key="segment.label" class="row">
            <span>
              分时 · {{ segment.label }}
              <template v-if="segment.averageRate !== null">
                （¥{{ formatNumber(segment.averageRate, 4) }}/kWh）
              </template>
            </span>
            <b>
              {{ formatNumber(segment.energyKwh, 2) }} kWh · ¥
              {{ formatNumber(segment.costYuan, 2) }}
            </b>
          </div>
          <div v-if="detail.sessionFeeYuan !== null && detail.sessionFeeYuan > 0" class="row">
            <span>围栏服务费</span>
            <b>¥ {{ formatNumber(detail.sessionFeeYuan, 2) }}</b>
          </div>
        </template>
      </div>

      <p v-if="costNoteText" class="mini-note">{{ costNoteText }}</p>
      <p v-if="detail.cost.amountYuan === null" class="mini-note">
        电价未配置时费用指标不可用（不会显示为 0 元）。可在「设置 →
        电价与围栏」配置分时电价，或先为本次充电手工填写费用。
      </p>

      <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px">
        <BaseButton size="small" icon="edit" @click="emit('edit-cost')">
          {{ detail.cost.source === 'override' ? '修改费用' : '手工填写费用' }}
        </BaseButton>
        <BaseButton
          v-if="detail.cost.source === 'override'"
          size="small"
          variant="danger"
          icon="trash"
          @click="emit('clear-cost')"
        >
          清除覆盖
        </BaseButton>
      </div>
    </template>

    <BaseEmptyBox v-else title="选择一次充电">
      点击下方任意充电记录，查看功率曲线与费用明细。
    </BaseEmptyBox>
  </article>
</template>
