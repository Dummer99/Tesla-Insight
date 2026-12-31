<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import type {
  ReportPeriodKind,
  StatsReportResponse,
  StatsTrendResponse,
  TrendGranularity,
} from '@tesla-insight/shared';
import BaseAnchorNav from '../../../components/base/BaseAnchorNav.vue';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseSeg from '../../../components/base/BaseSeg.vue';
import BaseSkeleton from '../../../components/base/BaseSkeleton.vue';
import BaseStateCard from '../../../components/base/BaseStateCard.vue';
import PageHeader from '../../../components/base/PageHeader.vue';
import { useAsyncData } from '../../../composables/use-async-data';
import { usePageHeader } from '../../../composables/use-page-header';
import { useToast } from '../../../composables/use-toast';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { renderReportPoster } from '../../../utils/poster';
import { nowLocal, toLocal } from '../../../utils/time';
import {
  consumptionUnitLabel,
  distanceUnitLabel,
  toDisplayConsumption,
  toDisplayDistance,
} from '../../../utils/units';
import { buildExportUrl, getStatsReport, getStatsTrend } from '../api/stats.api';
import ConsumptionTrendCard from '../components/ConsumptionTrendCard.vue';
import CostCard from '../components/CostCard.vue';
import RankedCard from '../components/RankedCard.vue';
import ReportSummaryCard from '../components/ReportSummaryCard.vue';
import StateCard from '../components/StateCard.vue';
import TempConsumptionCard from '../components/TempConsumptionCard.vue';
import TrendKmCard from '../components/TrendKmCard.vue';

interface StatsBundle {
  report: StatsReportResponse;
  trend: StatsTrendResponse;
}

const appStore = useAppStore();
const router = useRouter();
const toast = useToast();

const period = ref<ReportPeriodKind>('week');
const anchorDate = ref<string | undefined>(undefined);
const sharing = ref(false);

const periodOptions = [
  { value: 'week', label: '周报' },
  { value: 'month', label: '月报' },
  { value: 'year', label: '年报' },
];
const granularityOptions = [
  { value: 'day', label: '日' },
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
];

/** 趋势粒度：默认周报/月报按日、年报按月；用户可手动切换覆盖 */
const granularityOverride = ref<TrendGranularity | null>(null);
const defaultGranularity = computed<TrendGranularity>(() =>
  period.value === 'year' ? 'month' : 'day',
);
const granularity = computed<TrendGranularity>(
  () => granularityOverride.value ?? defaultGranularity.value,
);
const granularityModel = computed<string>({
  get: () => granularity.value,
  set: (value) => {
    granularityOverride.value = value as TrendGranularity;
  },
});

const state = useAsyncData<StatsBundle>(async () => {
  const carId = appStore.currentCarId as number;
  const report = await getStatsReport(carId, period.value, anchorDate.value);
  const trend = await getStatsTrend(carId, {
    from: report.period.from,
    to: report.period.to,
    granularity: granularity.value,
  });
  return { report, trend };
});

const report = computed(() => state.data.value?.report ?? null);
const trend = computed(() => state.data.value?.trend ?? null);

const subtitle = computed(() => {
  const current = report.value;
  if (!current) return '加载中…';
  const unit = distanceUnitLabel(appStore.distanceUnit);
  return `${current.period.label} · ${current.drive.trips} 段 · ${formatNumber(
    toDisplayDistance(current.drive.km, appStore.distanceUnit),
    1,
  )} ${unit}`;
});
const eyebrow = computed(() => `Statistics · ${report.value?.period.label ?? '…'}`);
usePageHeader(() => ({ title: '统计', subtitle: subtitle.value }));

const canGoNext = computed(() => {
  const current = report.value;
  if (!current) return false;
  return toLocal(current.period.to).isBefore(nowLocal());
});

const showSkeleton = computed(
  () => (!appStore.carsLoaded || state.loading.value) && !report.value && !state.error.value,
);
const showError = computed(() => Boolean(state.error.value) && !report.value);

function setPeriod(next: string): void {
  if (period.value === next) return;
  period.value = next as ReportPeriodKind;
  anchorDate.value = undefined;
  granularityOverride.value = null;
}

function goPrevious(): void {
  const current = report.value;
  if (!current) return;
  anchorDate.value = toLocal(current.period.from).subtract(1, 'day').format('YYYY-MM-DD');
}

function goNext(): void {
  const current = report.value;
  if (!current || !canGoNext.value) return;
  anchorDate.value = toLocal(current.period.to).format('YYYY-MM-DD');
}

function goCurrent(): void {
  anchorDate.value = undefined;
}

function openDrive(driveId: number): void {
  void router.push(`/drives/${driveId}`);
}

/** 生成可打印报告：调用浏览器打印对话框，可「另存为 PDF」（零依赖，样式见 base.css @media print） */
function printReport(): void {
  const current = report.value;
  if (!current) return;
  const previousTitle = document.title;
  document.title = `Tesla-Insight-${current.period.kind}-${current.period.key}`;
  window.addEventListener(
    'afterprint',
    () => {
      document.title = previousTitle;
    },
    { once: true },
  );
  window.print();
}

function downloadCsv(dataset: 'drives' | 'charges'): void {
  const current = report.value;
  const carId = appStore.currentCarId;
  if (!current || !carId) return;
  const url = buildExportUrl(dataset, carId, current.period.from, current.period.to);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  toast.show(`已开始下载${dataset === 'drives' ? '行程' : '充电'} CSV`);
}

async function sharePoster(): Promise<void> {
  const current = report.value;
  if (!current || sharing.value) return;
  sharing.value = true;
  try {
    const unit = appStore.distanceUnit;
    const kmText = formatNumber(toDisplayDistance(current.drive.km, unit), 1);
    const change = current.compare.kmPct;
    const compareText =
      change === null
        ? `上期 ${current.previousPeriod.label}`
        : `里程环比 ${change > 0 ? '▲' : change < 0 ? '▼' : ''} ${formatNumber(
            Math.abs(change),
            1,
          )}%（上期 ${current.previousPeriod.label}）`;
    const blob = await renderReportPoster({
      title:
        current.period.kind === 'week' ? '周报' : current.period.kind === 'month' ? '月报' : '年报',
      periodLabel: current.period.label,
      kmText,
      distanceUnit: distanceUnitLabel(unit),
      compareText,
      stats: [
        { label: '行程数', value: String(current.drive.trips), unit: '段' },
        {
          label: '平均能耗',
          value:
            current.drive.avgConsumptionWhKm !== null
              ? formatNumber(toDisplayConsumption(current.drive.avgConsumptionWhKm, unit), 0)
              : DASH,
          unit: consumptionUnitLabel(unit),
        },
        {
          label: '驾驶时长',
          value: formatNumber(current.drive.minutes / 60, 1),
          unit: 'h',
        },
        {
          label: '充电电量',
          value: formatNumber(current.charge.energyAddedKwh, 2),
          unit: 'kWh',
        },
        {
          label: '每公里成本',
          value:
            current.cost.costPerKm !== null ? `¥${formatNumber(current.cost.costPerKm, 2)}` : DASH,
          unit: '',
        },
        {
          label: '碳减排',
          value: current.carbon.kg !== null ? formatNumber(current.carbon.kg, 1) : DASH,
          unit: 'kg CO₂',
        },
      ],
      footer: `${formatNumber(current.drive.trips)} 段行程 · 充电 ${current.charge.count} 次 · 对比 ${current.previousPeriod.label}`,
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `tesla-insight-${current.period.kind}-${current.period.key}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast.show('分享长图已生成（1080 × 1920）');
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '长图生成失败');
  } finally {
    sharing.value = false;
  }
}

onMounted(() => {
  void (async () => {
    await appStore.loadCars();
    if (appStore.currentCarId) await state.run();
  })();
});

watch(
  () => [appStore.currentCarId, appStore.syncTick],
  () => {
    if (appStore.currentCarId) void state.run();
  },
);

watch([period, anchorDate], () => {
  if (appStore.currentCarId) void state.run();
});

watch(granularity, () => {
  if (appStore.currentCarId) void state.run();
});

const sectionNav = [
  { id: 'sec-report-summary', label: '报告总览' },
  { id: 'sec-rank', label: '能耗之最' },
  { id: 'sec-trend-km', label: '里程趋势' },
  { id: 'sec-trend-consumption', label: '能耗趋势' },
  { id: 'sec-temp', label: '温度能耗' },
  { id: 'sec-cost', label: '成本分析' },
  { id: 'sec-state', label: '在线停放' },
  { id: 'sec-export', label: '导出分享' },
];
</script>

<template>
  <section>
    <PageHeader :eyebrow="eyebrow" title="统计" :subtitle="subtitle" />

    <div class="seg-inline report-controls">
      <div class="rc-row rc-period">
        <BaseSeg :model-value="period" :options="periodOptions" @update:model-value="setPeriod" />
      </div>
      <div class="rc-row rc-nav">
        <BaseButton
          size="small"
          variant="ghost"
          icon="arrow-l"
          :disabled="!report"
          @click="goPrevious"
        >
          上一期
        </BaseButton>
        <div class="report-period-wrap">
          <span class="report-period">{{ report?.period.label ?? '' }}</span>
          <button v-if="anchorDate" type="button" class="report-current" @click="goCurrent">
            回到本期
          </button>
        </div>
        <BaseButton size="small" variant="ghost" :disabled="!canGoNext" @click="goNext">
          下一期 →
        </BaseButton>
      </div>
      <div class="rc-row rc-gran">
        <span class="report-gran-label">趋势粒度</span>
        <BaseSeg v-model="granularityModel" :options="granularityOptions" />
      </div>
    </div>

    <BaseSkeleton v-if="showSkeleton" />
    <BaseStateCard
      v-else-if="showError"
      variant="error"
      title="统计报告加载失败"
      :description="state.error.value ?? '请稍后重试。'"
      action-text="重试"
      @action="state.run"
    />
    <BaseStateCard
      v-else-if="!appStore.carsLoaded || !appStore.currentCarId"
      variant="error"
      title="尚未连接车辆"
      description="请确认 TeslaMate 数据源可用后重试。"
      action-text="重试"
      @action="state.run"
    />

    <template v-else-if="report && trend">
      <BaseAnchorNav :items="sectionNav" />
      <div class="grid">
        <ReportSummaryCard id="sec-report-summary" :report="report" />
        <RankedCard id="sec-rank" :ranked="report.ranked" @open="openDrive" />
        <TrendKmCard id="sec-trend-km" :points="trend.points" :granularity="trend.granularity" />
        <ConsumptionTrendCard
          id="sec-trend-consumption"
          :points="trend.points"
          :granularity="trend.granularity"
        />
        <TempConsumptionCard id="sec-temp" :report="report" />
        <CostCard id="sec-cost" :report="report" />
        <StateCard id="sec-state" :state="report.state" />
        <BaseCard id="sec-export" class="c4" title="导出与分享" meta="本期数据">
          <div style="display: flex; gap: 8px; flex-wrap: wrap">
            <BaseButton size="small" icon="download" @click="downloadCsv('drives')">
              导出行程 CSV
            </BaseButton>
            <BaseButton size="small" icon="download" @click="downloadCsv('charges')">
              导出充电 CSV
            </BaseButton>
            <BaseButton
              size="small"
              variant="primary"
              icon="share"
              :disabled="sharing"
              @click="sharePoster"
            >
              {{ sharing ? '生成中…' : '生成分享长图' }}
            </BaseButton>
            <BaseButton size="small" icon="file" @click="printReport">打印 / 存为 PDF</BaseButton>
          </div>
          <p class="mini-note">
            行程 CSV 含 12 列（时间 / 距离 / 能耗 / 起终点 / 爬升下降），充电 CSV
            含费用与来源；单次导出上限 5000 行，UTF-8 BOM 便于 Excel 直接打开。分享长图为 1080 ×
            1920 PNG；「打印 / 存为 PDF」会隐藏导航并排版全部报告卡片，可在打印对话框选择「另存为
            PDF」。
          </p>
        </BaseCard>
      </div>
    </template>
  </section>
</template>

<style scoped>
.report-controls {
  align-items: center !important;
  gap: 10px !important;
}
.rc-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}
.report-period-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}
.report-period {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--text);
  font-variant-numeric: tabular-nums;
  padding: 0 4px;
  white-space: nowrap;
}
.report-current {
  border: 0;
  background: none;
  padding: 4px 2px;
  color: var(--accent-2);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.report-gran-label {
  font-size: 11.5px;
  color: var(--text-3);
  margin-left: 6px;
  white-space: nowrap;
}
@media (max-width: 950px) {
  .report-controls {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: stretch !important;
    gap: 10px !important;
    overflow: visible;
    padding: 0 0 14px;
    margin: 0;
  }
  .rc-row {
    width: 100%;
  }
  .rc-period .seg {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    width: 100%;
  }
  .rc-period .seg button {
    padding: 9px 0;
    font-size: 13px;
  }
  .rc-nav {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 6px;
  }
  .rc-nav :deep(.btn) {
    padding: 0 8px;
    font-size: 12px;
  }
  .report-period-wrap {
    flex-direction: column;
    gap: 1px;
    min-width: 0;
    text-align: center;
  }
  .report-period {
    padding: 0;
    font-size: 12px;
    line-height: 1.4;
  }
  .report-current {
    font-size: 11.5px;
    padding: 2px;
  }
  .rc-gran {
    justify-content: space-between;
    gap: 10px;
    padding: 2px 0 0;
  }
  .rc-gran .seg {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .rc-gran .seg button {
    padding: 8px 0;
  }
  .report-gran-label {
    margin-left: 0;
    font-size: 12px;
  }
}
</style>
