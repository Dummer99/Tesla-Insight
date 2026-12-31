<script setup lang="ts">
import { computed } from 'vue';
import type { StatsReportResponse } from '@tesla-insight/shared';
import BaseCard from '../../../components/base/BaseCard.vue';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import {
  consumptionUnitLabel,
  distanceUnitLabel,
  toDisplayConsumption,
  toDisplayDistance,
} from '../../../utils/units';

const props = defineProps<{ report: StatsReportResponse }>();
const appStore = useAppStore();

interface SummaryCell {
  label: string;
  value: string;
  unit: string;
  comparePct: number | null;
}

const cells = computed<SummaryCell[]>(() => {
  const unit = appStore.distanceUnit;
  const drive = props.report.drive;
  const compare = props.report.compare;
  return [
    {
      label: '行驶里程',
      value: formatNumber(toDisplayDistance(drive.km, unit), 1),
      unit: distanceUnitLabel(unit),
      comparePct: compare.kmPct,
    },
    { label: '行程数', value: String(drive.trips), unit: '段', comparePct: compare.tripsPct },
    {
      label: '驾驶时长',
      value: formatNumber(drive.minutes / 60, 1),
      unit: 'h',
      comparePct: null,
    },
    {
      label: '平均能耗',
      value:
        drive.avgConsumptionWhKm !== null
          ? formatNumber(toDisplayConsumption(drive.avgConsumptionWhKm, unit), 0)
          : DASH,
      unit: consumptionUnitLabel(unit),
      comparePct: compare.consumptionPct,
    },
    {
      label: '净耗电',
      value: drive.energyKwh !== null ? formatNumber(drive.energyKwh, 2) : DASH,
      unit: 'kWh',
      comparePct: compare.energyPct,
    },
    {
      label: '充电',
      value: `${props.report.charge.count} 次`,
      unit: `${formatNumber(props.report.charge.energyAddedKwh, 2)} kWh`,
      comparePct: null,
    },
  ];
});

function compareText(pct: number | null): string {
  if (pct === null) return '—';
  if (pct === 0) return '持平';
  return `${pct > 0 ? '▲' : '▼'} ${formatNumber(Math.abs(pct), 1)}%`;
}

function compareStyle(pct: number | null, invertGood = false): Record<string, string> {
  if (pct === null || pct === 0) return { color: 'var(--text-3)' };
  const positive = pct > 0;
  const good = invertGood ? !positive : positive;
  return { color: good ? 'var(--green)' : 'var(--amber)' };
}
</script>

<template>
  <BaseCard class="c7" title="报告总览" :meta="`对比上期（${report.previousPeriod.label}）`">
    <div class="report-grid">
      <div v-for="cell in cells" :key="cell.label" class="report-cell">
        <label>{{ cell.label }}</label>
        <b
          >{{ cell.value }}<span>{{ cell.unit }}</span></b
        >
        <div
          class="compare"
          :style="
            cell.label === '平均能耗'
              ? compareStyle(cell.comparePct, true)
              : compareStyle(cell.comparePct)
          "
        >
          {{ compareText(cell.comparePct) }}
          <em v-if="cell.comparePct !== null">环比</em>
        </div>
      </div>
    </div>
    <p class="mini-note">
      口径：里程/行程按 <code>drives.start_date</code> 在 Asia/Shanghai 自然周期内统计；能耗 =
      Σ净耗电 ÷ Σ里程（Wh/km）；本期与上期同长度周期对比。
    </p>
  </BaseCard>
</template>

<style scoped>
.report-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px 14px;
}
.report-cell label {
  display: block;
  font-size: 10.5px;
  font-weight: 650;
  letter-spacing: 0.08em;
  color: var(--text-3);
  margin-bottom: 6px;
}
.report-cell b {
  display: block;
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.report-cell b span {
  font-size: 11px;
  color: var(--text-3);
  margin-left: 6px;
  font-weight: 500;
  letter-spacing: 0;
  white-space: nowrap;
}
@media (max-width: 950px) {
  .report-cell b {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 6px;
  }
  .report-cell b span {
    margin-left: 0;
  }
}
.compare {
  margin-top: 6px;
  font-size: 11.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.compare em {
  font-style: normal;
  font-weight: 500;
  color: var(--text-3);
  margin-left: 4px;
}
@media (max-width: 950px) {
  .report-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
