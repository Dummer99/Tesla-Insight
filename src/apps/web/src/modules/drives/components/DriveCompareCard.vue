<script setup lang="ts">
import { computed } from 'vue';
import type { DriveCompareItem } from '@tesla-insight/shared';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatDateTime } from '../../../utils/time';
import {
  consumptionUnitLabel,
  distanceUnitLabel,
  speedUnitLabel,
  toDisplayConsumption,
  toDisplayDistance,
  toDisplaySpeed,
} from '../../../utils/units';

const props = defineProps<{
  items: ReadonlyArray<DriveCompareItem>;
  loading: boolean;
}>();
const emit = defineEmits<{ (event: 'close'): void }>();

const appStore = useAppStore();

const rows = computed(() => {
  const unit = appStore.distanceUnit;
  const items = props.items;
  return [
    {
      label: '距离',
      values: items.map((item) =>
        item.distanceKm !== null
          ? `${formatNumber(toDisplayDistance(item.distanceKm, unit), 1)} ${distanceUnitLabel(unit)}`
          : DASH,
      ),
    },
    {
      label: '时长',
      values: items.map((item) => (item.durationMin !== null ? `${item.durationMin} min` : DASH)),
    },
    {
      label: '平均速度',
      values: items.map((item) =>
        item.avgSpeedKmh !== null
          ? `${formatNumber(toDisplaySpeed(item.avgSpeedKmh, unit), 1)} ${speedUnitLabel(unit)}`
          : DASH,
      ),
    },
    {
      label: '最高速度',
      values: items.map((item) =>
        item.speedMaxKmh !== null
          ? `${formatNumber(toDisplaySpeed(item.speedMaxKmh, unit), 0)} ${speedUnitLabel(unit)}`
          : DASH,
      ),
    },
    {
      label: '耗电',
      values: items.map((item) =>
        item.energyKwh !== null ? `${formatNumber(item.energyKwh, 2)} kWh` : DASH,
      ),
    },
    {
      label: '能耗',
      values: items.map((item) =>
        item.consumptionWhKm !== null
          ? `${formatNumber(toDisplayConsumption(item.consumptionWhKm, unit), 0)} ${consumptionUnitLabel(unit)}`
          : DASH,
      ),
    },
    {
      label: '爬升 / 下降',
      values: items.map((item) => `${item.ascentM ?? DASH} / ${item.descentM ?? DASH} m`),
    },
  ];
});

function shortRoute(item: DriveCompareItem): string {
  return `${item.startAddress ?? '未知起点'} → ${item.endAddress ?? '未知终点'}`;
}
</script>

<template>
  <article class="card c7 detail-card compare-card">
    <div class="compare-hd">
      <div>
        <h3>行程对比</h3>
        <p class="compare-sub">{{ items.length }} 段行程 · 并排对比能耗与里程</p>
      </div>
      <BaseButton size="small" variant="ghost" icon="x" @click="emit('close')">退出对比</BaseButton>
    </div>

    <p v-if="loading && items.length === 0" class="mini-note">正在计算对比数据…</p>
    <BaseEmptyBox v-else-if="items.length === 0" title="暂无对比数据">
      请退出对比后重新选择 2–5 段行程。
    </BaseEmptyBox>
    <template v-else>
      <div class="compare-scroll">
        <div
          class="compare-grid"
          :style="{ gridTemplateColumns: `92px repeat(${items.length}, minmax(128px, 1fr))` }"
        >
          <div class="cmp-cell cmp-head">指标</div>
          <div v-for="item in items" :key="`head-${item.id}`" class="cmp-cell cmp-head">
            <b :title="shortRoute(item)">{{ shortRoute(item) }}</b>
            <small>{{ formatDateTime(item.startDate) }}</small>
          </div>
          <template v-for="row in rows" :key="row.label">
            <div class="cmp-cell cmp-label">{{ row.label }}</div>
            <div
              v-for="(value, index) in row.values"
              :key="`${row.label}-${index}`"
              class="cmp-cell"
            >
              {{ value }}
            </div>
          </template>
        </div>
      </div>
      <p class="mini-note">
        数据来源：TeslaMate 只读表（行程汇总 + 功率积分）；对比最多 5 段行程，按选择顺序排列。
      </p>
    </template>
  </article>
</template>

<style scoped>
.compare-hd {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}
.compare-hd h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.compare-sub {
  margin: 5px 0 0;
  font-size: 12px;
  color: var(--text-3);
}
.compare-scroll {
  overflow-x: auto;
}
.compare-grid {
  display: grid;
  min-width: 100%;
  border-top: 1px solid var(--line);
}
.cmp-cell {
  padding: 10px 10px;
  border-bottom: 1px solid var(--line);
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cmp-head {
  display: flex;
  flex-direction: column;
  gap: 4px;
  white-space: normal;
  color: var(--text-2);
}
.cmp-head b {
  font-size: 12px;
  font-weight: 600;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.cmp-head small {
  font-size: 11px;
  color: var(--text-3);
}
.cmp-label {
  color: var(--text-3);
  font-size: 11.5px;
  padding-left: 0;
}
</style>
