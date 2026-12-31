<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type {
  ChargeAnalysisResponse,
  ChargeDetail as ChargeDetailDto,
  ChargeListItem,
  ChargeListResponse,
  ChargingCostStatus,
} from '@tesla-insight/shared';
import { ONGOING_CHARGE_STALE_HOURS } from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseAnchorNav from '../../../components/base/BaseAnchorNav.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseChip from '../../../components/base/BaseChip.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import BaseSheet from '../../../components/base/BaseSheet.vue';
import type { SheetField } from '../../../components/base/base.types';
import BaseSkeleton from '../../../components/base/BaseSkeleton.vue';
import BaseStateCard from '../../../components/base/BaseStateCard.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import BatteryBar from '../../../components/base/BatteryBar.vue';
import BarChart from '../../../components/charts/BarChart.vue';
import PageHeader from '../../../components/base/PageHeader.vue';
import { useAsyncData } from '../../../composables/use-async-data';
import { useMediaQuery } from '../../../composables/use-media-query';
import { usePageHeader } from '../../../composables/use-page-header';
import { usePolling } from '../../../composables/use-polling';
import { useToast } from '../../../composables/use-toast';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatDateTime, formatShortRange, lastDaysRangeIso } from '../../../utils/time';
import {
  deleteChargeCost,
  getChargeAnalysis,
  getChargeDetail,
  getChargingCostStatus,
  listCharges,
  putChargeCost,
} from '../api/charge.api';
import ChargeDetail from '../components/ChargeDetail.vue';

const appStore = useAppStore();
const route = useRoute();
const router = useRouter();
const toast = useToast();
const isMobile = useMediaQuery('(max-width: 950px)');

type RangeKey = '14d' | '30d' | '90d' | 'all';
const rangeOptions: Array<{ value: RangeKey; label: string }> = [
  { value: '14d', label: '近 14 天' },
  { value: '30d', label: '近 30 天' },
  { value: '90d', label: '近 90 天' },
  { value: 'all', label: '历史全部' },
];
const rangeKey = ref<RangeKey>('14d');
const searchText = ref('');
const searchQuery = ref('');

function listRange(): { from: string; to: string } {
  if (rangeKey.value === 'all') {
    return {
      from: appStore.currentCar?.dataStartDate ?? lastDaysRangeIso(365).from,
      to: new Date().toISOString(),
    };
  }
  const days = rangeKey.value === '30d' ? 30 : rangeKey.value === '90d' ? 90 : 14;
  return lastDaysRangeIso(days);
}

const selectedId = computed<number | null>(() => {
  const raw = route.params.id;
  if (typeof raw !== 'string') return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
});

const listState = useAsyncData<ChargeListResponse>(() => {
  const range = listRange();
  return listCharges({
    carId: appStore.currentCarId as number,
    from: range.from,
    to: range.to,
    page: 1,
    pageSize: 100,
    ...(searchQuery.value ? { q: searchQuery.value } : {}),
  });
});

const detailState = useAsyncData<ChargeDetailDto>(() => {
  return getChargeDetail(selectedId.value as number, appStore.currentCarId as number);
});

const costStatusState = useAsyncData<ChargingCostStatus>(() => {
  return getChargingCostStatus(appStore.currentCarId as number);
});

const analysisState = useAsyncData<ChargeAnalysisResponse>(() => {
  const range = lastDaysRangeIso(90);
  return getChargeAnalysis(appStore.currentCarId as number, range.from, range.to);
});

const list = computed(() => listState.data.value);
const detail = computed(() => detailState.data.value);
const costStatus = computed(() => costStatusState.data.value);
const analysis = computed(() => analysisState.data.value);
const items = computed<ChargeListItem[]>(() => list.value?.items ?? []);
const ongoing = computed(() => items.value.find((item) => item.isOngoing) ?? null);
const detailReady = computed(() => detail.value !== null && detail.value.id === selectedId.value);

const TYPE_TEXT: Record<string, string> = { dc: '直流快充', ac: '交流家充', unknown: '充电记录' };

function isStaleOngoing(item: Pick<ChargeListItem, 'isOngoing' | 'startDate'>): boolean {
  return (
    item.isOngoing &&
    Date.now() - new Date(item.startDate).getTime() > ONGOING_CHARGE_STALE_HOURS * 3600_000
  );
}

const ongoingStale = computed(() => Boolean(ongoing.value && isStaleOngoing(ongoing.value)));

function typeText(item: ChargeListItem): string {
  if (item.isOngoing) return isStaleOngoing(item) ? '记录未闭环' : '充电中';
  return TYPE_TEXT[item.chargeType] ?? '充电记录';
}

function powerText(item: ChargeListItem): string {
  if (item.peakPowerKw !== null) return `峰值 ${formatNumber(item.peakPowerKw, 0)} kW`;
  if (item.avgPowerKw !== null) return `平均 ${formatNumber(item.avgPowerKw, 1)} kW`;
  return '功率未知';
}

const rangeLabel = computed(() =>
  rangeKey.value === 'all'
    ? '历史全部'
    : rangeKey.value === '30d'
      ? '近 30 天'
      : rangeKey.value === '90d'
        ? '近 90 天'
        : '近 14 天',
);
const subtitle = computed(() => {
  const data = list.value;
  if (!data) return '加载中…';
  return `${data.summary.count} 条记录 · ${formatNumber(data.summary.totalEnergyAddedKwh, 2)} kWh · ${data.summary.dcCount} 次直流 · ${rangeLabel.value}`;
});
const eyebrow = computed(() => `Charging · ${list.value?.summary.count ?? '—'} 次`);
usePageHeader(() => ({ title: '充电', subtitle: subtitle.value }));

const showSkeleton = computed(
  () => (!appStore.carsLoaded || listState.loading.value) && !list.value && !listState.error.value,
);
const showError = computed(() => Boolean(listState.error.value) && !list.value);

// ---------- 费用手工覆盖 ----------
const costSheetOpen = ref(false);
const costSaving = ref(false);
const costFields = computed<SheetField[]>(() => {
  const current = detail.value;
  const isOverride = current?.cost.source === 'override';
  return [
    {
      id: 'totalCost',
      label: '总费用（元）',
      value:
        isOverride && current?.cost.amountYuan !== null && current?.cost.amountYuan !== undefined
          ? String(current.cost.amountYuan)
          : '',
      inputmode: 'decimal',
      placeholder: '例如 35.60',
    },
    {
      id: 'unitPrice',
      label: '单价（元/kWh，可选）',
      value:
        isOverride && current?.costUnitPrice !== null && current?.costUnitPrice !== undefined
          ? String(current.costUnitPrice)
          : '',
      inputmode: 'decimal',
      placeholder: '例如 0.58',
    },
    {
      id: 'note',
      label: '备注（可选）',
      value: isOverride ? (current?.costNote ?? '') : '',
      inputmode: 'text',
      placeholder: '例如 家充月度结算',
    },
  ];
});
const costSheetDesc = computed(
  () =>
    `为本次充电手工记录费用（写入独立 app.charge_cost_overrides，不会修改 TeslaMate 原表）。${detail.value ? `充入电量 ${detail.value.energyAddedKwh !== null ? formatNumber(detail.value.energyAddedKwh, 2) : DASH} kWh。` : ''}`,
);

function openCostSheet(): void {
  if (!selectedId.value) return;
  costSheetOpen.value = true;
}

async function submitCost(values: Record<string, string>): Promise<void> {
  const chargeId = selectedId.value;
  if (!chargeId || !appStore.currentCarId || costSaving.value) return;
  const totalCost = Number(values.totalCost);
  if (!Number.isFinite(totalCost) || totalCost < 0) {
    toast.show('请输入合法的费用金额');
    return;
  }
  const unitRaw = values.unitPrice?.trim() ?? '';
  const unitPrice = unitRaw === '' ? null : Number(unitRaw);
  if (unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0)) {
    toast.show('请输入合法的单价');
    return;
  }
  const note = values.note?.trim() ? values.note.trim() : null;
  costSaving.value = true;
  try {
    await putChargeCost(chargeId, {
      carId: appStore.currentCarId,
      totalCost,
      unitPrice,
      note,
    });
    toast.show('已保存费用覆盖');
    await Promise.all([detailState.run(), listState.run()]);
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '保存失败，请稍后重试');
  } finally {
    costSaving.value = false;
  }
}

async function clearCost(): Promise<void> {
  const chargeId = selectedId.value;
  if (!chargeId || !appStore.currentCarId) return;
  try {
    await deleteChargeCost(chargeId, appStore.currentCarId);
    toast.show('已清除费用覆盖');
    await Promise.all([detailState.run(), listState.run()]);
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '清除失败，请稍后重试');
  }
}

// ---------- 数据加载 ----------
async function loadList(): Promise<void> {
  if (!appStore.currentCarId) return;
  await listState.run();
  const data = listState.data.value;
  if (!isMobile.value && !selectedId.value && data && data.items[0]) {
    void router.replace(`/charging/${data.items[0].id}`);
  }
}

function selectCharge(chargeId: number): void {
  if (selectedId.value !== chargeId) void router.push(`/charging/${chargeId}`);
}

function closeDetail(): void {
  void router.push('/charging');
}

function setRange(next: RangeKey): void {
  if (rangeKey.value === next) return;
  rangeKey.value = next;
  void loadList();
}

let searchTimer: ReturnType<typeof setTimeout> | null = null;
watch(searchText, (value) => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const next = value.trim();
    if (next === searchQuery.value) return;
    searchQuery.value = next;
    void loadList();
  }, 320);
});
onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

watch(
  selectedId,
  (id) => {
    if (id && appStore.currentCarId) void detailState.run();
  },
  { immediate: true },
);

watch(
  () => [appStore.currentCarId, appStore.syncTick],
  () => {
    void loadList();
    void costStatusState.run();
    void analysisState.run();
    if (selectedId.value && appStore.currentCarId) void detailState.run();
  },
);

onMounted(() => {
  void (async () => {
    await appStore.loadCars();
    if (!appStore.currentCarId) return;
    await Promise.all([loadList(), costStatusState.run(), analysisState.run()]);
    if (selectedId.value) void detailState.run();
  })();
});

// 充电中 60s 轮询（仅当存在进行中充电且页面在前台）
usePolling(() => {
  if (appStore.currentCarId && ongoing.value && !ongoingStale.value) {
    void listState.run();
    if (selectedId.value) void detailState.run();
  }
}, 60_000);

const touRows = computed(() => {
  const status = costStatus.value;
  if (!status) return [];
  if (!status.configured) {
    return [
      { label: '谷时 00:00 – 08:00', value: '¥ —', tone: 'dim' as const },
      { label: '平时 08:00 – 18:00', value: '¥ —', tone: 'dim' as const },
      { label: '峰时 18:00 – 24:00', value: '¥ —', tone: 'dim' as const },
    ];
  }
  return [
    {
      label: '配置来源',
      value: status.app.configured ? '应用电价配置' : 'TeslaMate 公开表',
    },
    { label: '地理围栏', value: `${status.geofenceCount} 个` },
    { label: '分时电价规则', value: `${status.touRateCount} 条` },
    {
      label: '默认电价',
      value: status.defaultRate !== null ? `¥ ${formatNumber(status.defaultRate, 4)}/kWh` : '—',
      tone: status.defaultRate !== null ? ('default' as const) : ('dim' as const),
    },
  ];
});

// ---------- 充电分析（近 90 天：类型占比 / 时段分布 / 充电站统计） ----------
const DONUT_CIRCUMFERENCE = 2 * Math.PI * 38;
const dcSharePct = computed(() => analysis.value?.summary.dc.countSharePct ?? 0);
const dcDash = computed(
  () => (DONUT_CIRCUMFERENCE * Math.max(0, Math.min(100, dcSharePct.value))) / 100,
);
const dcShareText = computed(() => `${Math.round(dcSharePct.value)}%`);
const avgDurationText = computed(() => {
  const summary = analysis.value?.summary;
  if (!summary || summary.chargeCount === 0) return DASH;
  return `${Math.round(summary.totalDurationMin / summary.chargeCount)} min`;
});
const typeRows = computed(() => {
  const summary = analysis.value?.summary;
  if (!summary) return [];
  return [
    { label: '充电次数', value: `${summary.chargeCount} 次` },
    { label: '总电量', value: `${formatNumber(summary.totalEnergyKwh, 1)} kWh` },
    {
      label: '单次均量',
      value: summary.avgEnergyKwh !== null ? `${formatNumber(summary.avgEnergyKwh, 2)} kWh` : DASH,
    },
    {
      label: '直流电量占比',
      value:
        summary.dc.energySharePct !== null
          ? `${formatNumber(summary.dc.energySharePct, 1)}%`
          : DASH,
    },
    {
      label: '交流电量占比',
      value:
        summary.ac.energySharePct !== null
          ? `${formatNumber(summary.ac.energySharePct, 1)}%`
          : DASH,
    },
  ];
});
const hourlyCounts = computed(() => (analysis.value?.hourly ?? []).map((bucket) => bucket.count));
const hourLabels = computed(() =>
  (analysis.value?.hourly ?? []).map((bucket) => String(bucket.hour)),
);
const peakCount = computed(() => {
  const data = analysis.value;
  if (!data || data.peakHour === null) return 0;
  return data.hourly[data.peakHour]?.count ?? 0;
});
const stationRows = computed(() =>
  (analysis.value?.stations ?? []).map((station, index) => ({
    key: station.addressId !== null ? `id-${station.addressId}` : `unknown-${index}`,
    label: station.label,
    isTop: index === 0 && station.chargeCount > 1,
    meta: [
      [station.county, station.city].filter(Boolean).join(' · '),
      station.lastChargeDate ? `最近 ${formatDateTime(station.lastChargeDate)}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
    countText: `${station.chargeCount} 次`,
    energyText: `${formatNumber(station.energyKwh, 2)} kWh`,
  })),
);

const livePercent = computed(() => ongoing.value?.startBatteryLevel ?? 0);

const sectionNav = [
  { id: 'sec-list', label: '充电记录' },
  { id: 'sec-tou', label: '分时电价' },
  { id: 'sec-type', label: '充电类型' },
  { id: 'sec-hourly', label: '时段分布' },
  { id: 'sec-station', label: '充电站' },
];
</script>

<template>
  <section>
    <PageHeader :eyebrow="eyebrow" title="充电" :subtitle="subtitle" />

    <div class="seg-inline list-controls" role="group" aria-label="充电范围与搜索">
      <div class="chips">
        <BaseChip
          v-for="option in rangeOptions"
          :key="option.value"
          :active="rangeKey === option.value"
          @click="setRange(option.value)"
        >
          {{ option.label }}
        </BaseChip>
      </div>
      <label class="search-box">
        <AppIcon name="search" />
        <input
          v-model="searchText"
          type="search"
          enterkeyhint="search"
          placeholder="搜索充电地点 / 地址 / ID"
          aria-label="搜索充电记录"
        />
      </label>
    </div>

    <BaseSkeleton v-if="showSkeleton" />
    <BaseStateCard
      v-else-if="showError"
      variant="error"
      title="充电记录加载失败"
      :description="listState.error.value ?? '请稍后重试。'"
      action-text="重试"
      @action="loadList"
    />
    <BaseStateCard
      v-else-if="!appStore.carsLoaded || !appStore.currentCarId"
      variant="error"
      title="尚未连接车辆"
      description="请确认 TeslaMate 数据源可用后重试。"
      action-text="重试"
      @action="loadList"
    />

    <template v-else>
      <BaseAnchorNav :items="sectionNav" />
      <div class="grid charging-grid">
        <div v-if="ongoing" class="card live-card c12">
          <div class="card-hd">
            <h3>{{ ongoingStale ? '充电记录未闭环' : '正在充电' }}</h3>
            <BaseTag :tone="ongoingStale ? 'warn' : 'live'">
              {{ ongoingStale ? '数据异常' : '实时' }}
            </BaseTag>
          </div>
          <div class="live-top">
            <div>
              <div class="live-num">
                {{ ongoing.energyAddedKwh !== null ? formatNumber(ongoing.energyAddedKwh, 2) : DASH
                }}<span>kWh</span>
              </div>
              <div class="live-sub">
                {{ formatShortRange(ongoing.startDate, ongoing.endDate) }} ·
                {{ ongoing.durationMin !== null ? `已持续 ${ongoing.durationMin} 分钟` : '进行中' }}
              </div>
            </div>
            <div class="live-meta">
              <BaseTag tone="plain">
                起始电量
                {{ ongoing.startBatteryLevel !== null ? `${ongoing.startBatteryLevel}%` : DASH }}
              </BaseTag>
              <BaseTag tone="warn">尚未闭环</BaseTag>
            </div>
          </div>
          <BatteryBar :percent="livePercent" />
          <p class="mini-note">
            <template v-if="ongoingStale">
              该充电记录已超过 {{ ONGOING_CHARGE_STALE_HOURS }} 小时仍未结束（end_date
              为空），通常为 TeslaMate 未正常闭环的数据；不再按「实时充电」处理，可在 TeslaMate
              中重算该充电过程。
            </template>
            <template v-else>
              该充电过程 end_date 为空（进行中）。TeslaMate
              在充电结束后会自动补全电量变化、费用与功率曲线。
            </template>
          </p>
        </div>

        <ChargeDetail
          v-if="!isMobile || selectedId"
          :detail="detailReady ? detail : null"
          :loading="detailState.loading.value"
          :open="isMobile && Boolean(selectedId)"
          @close="closeDetail"
          @edit-cost="openCostSheet"
          @clear-cost="clearCost"
        />

        <BaseCard
          id="sec-tou"
          class="c5 tou-card"
          title="分时电价"
          link-text="去配置"
          @link="router.push('/settings')"
        >
          <BaseEmptyBox v-if="costStatus && !costStatus.configured" title="尚未配置电价规则">
            配置后自动按 峰 / 平 / 谷 拆分每次充电的电量与费用
          </BaseEmptyBox>
          <BaseRows :items="touRows" style="margin-top: 14px" />
          <p class="mini-note">
            <template v-if="costStatus && !costStatus.configured">
              电价未配置时费用指标不可用（不会显示为 0 元）；可在「设置 →
              电价与围栏」配置分时电价，或在单次充电详情中手工填写费用。
            </template>
            <template v-else>
              费用优先级：手工覆盖 &gt; TeslaMate 覆盖 &gt; 应用分时电价 &gt; TeslaMate 分时电价
              &gt; TeslaMate 原生费用。
            </template>
          </p>
        </BaseCard>

        <BaseCard id="sec-type" class="c4 type-card" title="充电类型" meta="近 90 天">
          <BaseEmptyBox v-if="!analysis || analysis.summary.chargeCount === 0" title="暂无充电记录">
            完成一次充电后统计直流 / 交流次数与电量占比。
          </BaseEmptyBox>
          <template v-else>
            <div class="donut-row">
              <div class="donut">
                <svg viewBox="0 0 96 96" aria-hidden="true">
                  <circle
                    cx="48"
                    cy="48"
                    r="38"
                    fill="none"
                    style="stroke: var(--inset-2)"
                    stroke-width="10"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r="38"
                    fill="none"
                    style="stroke: var(--blue)"
                    stroke-width="10"
                    :stroke-dasharray="`${dcDash} ${DONUT_CIRCUMFERENCE}`"
                    stroke-linecap="round"
                  />
                </svg>
                <div class="donut-center">
                  <div>
                    <b>{{ dcShareText }}</b>
                    <small>DC</small>
                  </div>
                </div>
              </div>
              <div class="donut-legend">
                直流快充 <b>{{ analysis.summary.dc.count }} 次</b><br />
                交流家充 <b>{{ analysis.summary.ac.count }} 次</b><br />
                平均时长 <b>{{ avgDurationText }}</b>
                <template v-if="analysis.summary.unknownCount > 0">
                  <br />类型未知 <b>{{ analysis.summary.unknownCount }} 次</b>
                </template>
              </div>
            </div>
            <BaseRows :items="typeRows" style="margin-top: 16px" />
            <p class="mini-note">
              直流 / 交流按充电采样 fast_charger_present 判定；占比中心为直流次数占比。
            </p>
          </template>
        </BaseCard>

        <BaseCard
          id="sec-hourly"
          class="c8 hourly-card"
          title="充电时段分布"
          :meta="
            analysis
              ? `${analysis.summary.chargeCount} 次充电 · 开始时刻（Asia/Shanghai）`
              : '加载中…'
          "
        >
          <template v-if="analysis && analysis.summary.chargeCount > 0">
            <BarChart
              :values="hourlyCounts"
              :labels="hourLabels"
              sparse
              unit="次"
              color="blue"
              :height="170"
              :precision="0"
              empty-title="暂无时段数据"
              empty-text="完成一次充电后即可查看时段分布。"
            />
            <div class="legend">
              <span><i style="background: var(--blue)" />各小时开始充电次数</span>
              <span v-if="analysis.peakHour !== null" class="right">
                高峰 {{ analysis.peakHour }}:00 · {{ peakCount }} 次
              </span>
            </div>
            <p class="mini-note">
              时段按充电开始时间归属到 Asia/Shanghai 本地小时；共
              {{ analysis.summary.chargeCount }} 次、{{
                formatNumber(analysis.summary.totalEnergyKwh, 1)
              }}
              kWh。
            </p>
          </template>
          <BaseEmptyBox v-else-if="analysis" title="暂无充电记录">
            完成一次充电后即可查看时段分布。
          </BaseEmptyBox>
          <BaseEmptyBox v-else-if="analysisState.error.value" title="充电分析加载失败">
            {{ analysisState.error.value }}
          </BaseEmptyBox>
          <p v-else class="mini-note">正在统计充电时段…</p>
        </BaseCard>

        <BaseCard
          id="sec-station"
          class="c12 station-card"
          title="充电站统计"
          :meta="analysis ? `${analysis.stationCount} 个地点 · 近 90 天 · 按次数排序` : '加载中…'"
        >
          <template v-if="stationRows.length > 0">
            <div class="station-list">
              <div v-for="(station, index) in stationRows" :key="station.key" class="station-row">
                <span class="station-rank">{{ index + 1 }}</span>
                <span class="station-main">
                  <b>
                    {{ station.label }}
                    <BaseTag v-if="station.isTop" tone="info">最常去</BaseTag>
                  </b>
                  <small>{{ station.meta }}</small>
                </span>
                <span class="station-kpi">
                  <b>{{ station.countText }}</b>
                  <small>{{ station.energyText }}</small>
                </span>
              </div>
            </div>
            <p class="mini-note">
              按充电地点地址聚合，展示次数最多的前 {{ stationRows.length }} 个地点（周期内共
              {{ analysis?.stationCount ?? 0 }} 个）。
            </p>
          </template>
          <BaseEmptyBox v-else-if="analysis" title="暂无充电站统计">
            完成一次充电后按地点聚合次数与电量。
          </BaseEmptyBox>
          <BaseEmptyBox v-else-if="analysisState.error.value" title="充电分析加载失败">
            {{ analysisState.error.value }}
          </BaseEmptyBox>
          <p v-else class="mini-note">正在聚合充电站…</p>
        </BaseCard>

        <div id="sec-list" class="card c12 list-card">
          <div class="card-hd">
            <h3>充电记录</h3>
            <span class="card-meta">
              共 {{ list?.summary.count ?? 0 }} 次 ·
              {{ formatNumber(list?.summary.totalEnergyAddedKwh ?? 0, 2) }} kWh
            </span>
          </div>
          <template v-if="items.length > 0">
            <button
              v-for="item in items"
              :key="item.id"
              type="button"
              class="chg-row"
              :class="{ on: item.id === selectedId, pending: item.isOngoing }"
              :aria-pressed="item.id === selectedId"
              @click="selectCharge(item.id)"
            >
              <span
                class="chg-icon"
                :class="item.isOngoing ? 'warn' : item.chargeType === 'dc' ? 'dc' : ''"
              >
                <AppIcon :name="item.isOngoing ? 'alert' : 'bolt'" />
              </span>
              <span class="chg-main">
                <b>{{ item.addressLabel ?? '未知地点' }} · {{ typeText(item) }}</b>
                <small>
                  {{ formatShortRange(item.startDate, item.endDate) }} ·
                  {{ item.durationMin !== null ? `${item.durationMin} 分钟` : DASH }} ·
                  {{ powerText(item) }}
                </small>
              </span>
              <span class="chg-kpi">
                <b
                  :style="
                    item.isOngoing && item.energyAddedKwh === null
                      ? { color: 'var(--amber)' }
                      : undefined
                  "
                >
                  {{
                    item.energyAddedKwh !== null
                      ? `${formatNumber(item.energyAddedKwh, 2)} kWh`
                      : '待补全'
                  }}
                </b>
                <small>
                  {{ item.startBatteryLevel ?? DASH }}% → {{ item.endBatteryLevel ?? DASH }}%
                </small>
              </span>
            </button>
            <p class="mini-note">点击任意记录查看充电功率曲线与费用明细。</p>
          </template>
          <BaseEmptyBox v-else title="还没有充电记录">
            TeslaMate 会在检测到充电开始时自动记录。
          </BaseEmptyBox>
        </div>
      </div>
    </template>

    <BaseSheet
      v-model:open="costSheetOpen"
      title="手工填写费用"
      :desc="costSheetDesc"
      :fields="costFields"
      ok-text="保存"
      @confirm="submitCost"
    />
  </section>
</template>

<style scoped>
.donut-legend {
  font-size: 12px;
  line-height: 1.85;
  color: var(--text-3);
}
.donut-legend b {
  color: var(--text);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.donut-center small {
  display: block;
  margin-top: 2px;
  font-size: 9.5px;
  letter-spacing: 0.08em;
  color: var(--text-3);
}
.station-list {
  display: flex;
  flex-direction: column;
}
.station-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 0;
  border-bottom: 1px solid var(--line);
}
.station-row:last-child {
  border-bottom: 0;
}
.station-rank {
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--inset);
  border: 1px solid var(--line);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}
.station-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.station-main b {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
}
.station-main small {
  font-size: 11.5px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.station-kpi {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  font-variant-numeric: tabular-nums;
}
.station-kpi b {
  font-size: 13px;
  font-weight: 600;
}
.station-kpi small {
  font-size: 11.5px;
  color: var(--text-3);
}
@media (max-width: 950px) {
  .charging-grid > .live-card {
    order: 0;
  }
  .charging-grid > .list-card {
    order: 1;
  }
  .charging-grid > .tou-card {
    order: 2;
  }
  .charging-grid > .type-card {
    order: 3;
  }
  .charging-grid > .hourly-card {
    order: 4;
  }
  .charging-grid > .station-card {
    order: 5;
  }
}
</style>
