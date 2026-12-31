<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { DriveDetail, DriveSimilarItem, DriveSimilarResponse } from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseSeg from '../../../components/base/BaseSeg.vue';
import BaseSheet from '../../../components/base/BaseSheet.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import type { SheetField } from '../../../components/base/base.types';
import CurveChart from '../../../components/charts/CurveChart.vue';
import type { CurveColor } from '../../../components/charts/chart.types';
import TrackMap from '../../../components/map/TrackMap.vue';
import { useAsyncData } from '../../../composables/use-async-data';
import { useToast } from '../../../composables/use-toast';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatDateTime, formatDateTimeRange, formatDurationMinutes } from '../../../utils/time';
import {
  consumptionUnitLabel,
  distanceUnitLabel,
  speedUnitLabel,
  toDisplayConsumption,
  toDisplayDistance,
  toDisplaySpeed,
} from '../../../utils/units';
import { deleteDriveAnnotation, getDriveSimilar, putDriveAnnotation } from '../api/drive.api';

const props = defineProps<{
  detail: DriveDetail | null;
  loading: boolean;
  /** 移动端全屏详情层是否展开 */
  open: boolean;
}>();

const emit = defineEmits<{
  (event: 'close'): void;
  (event: 'refresh'): void;
  (event: 'open-drive', id: number): void;
}>();
const appStore = useAppStore();
const toast = useToast();

type ChartMode = 'speed' | 'power' | 'battery' | 'elevation';
const chartMode = ref<ChartMode>('speed');

const CHART_META: Record<
  ChartMode,
  {
    title: string;
    color: CurveColor;
    field: 'speedKmh' | 'powerKw' | 'batteryLevel' | 'elevationM';
    unit: string;
    precision: number;
  }
> = {
  speed: { title: '车速曲线', color: 'blue', field: 'speedKmh', unit: 'km/h', precision: 0 },
  power: { title: '功率曲线', color: 'amber', field: 'powerKw', unit: 'kW', precision: 1 },
  battery: { title: '电量曲线', color: 'green', field: 'batteryLevel', unit: '%', precision: 0 },
  elevation: { title: '海拔曲线', color: 'accent', field: 'elevationM', unit: 'm', precision: 0 },
};

const chartOptions = [
  { value: 'speed', label: '车速' },
  { value: 'power', label: '功率' },
  { value: 'battery', label: '电量' },
  { value: 'elevation', label: '海拔' },
];

const durationText = computed(() =>
  props.detail ? formatDurationMinutes(props.detail.durationMin) : '',
);

const tag = computed(() => {
  const current = props.detail;
  if (!current) return { label: '', tone: 'plain' as const };
  if (current.endDate === null) return { label: '进行中', tone: 'live' as const };
  if (current.distanceKm !== null && current.distanceKm < 5) {
    return { label: '短途', tone: 'info' as const };
  }
  return { label: '行程', tone: 'plain' as const };
});

const metrics = computed(() => {
  const current = props.detail;
  if (!current) return [];
  const unit = appStore.distanceUnit;
  const distanceLabel = distanceUnitLabel(unit);
  const speedLabel = speedUnitLabel(unit);
  const averageSpeed =
    current.distanceKm !== null && current.durationMin !== null && current.durationMin > 0
      ? current.distanceKm / (current.durationMin / 60)
      : null;

  const values = [
    {
      label: '距离',
      value:
        current.distanceKm !== null
          ? formatNumber(toDisplayDistance(current.distanceKm, unit), 1)
          : DASH,
      unit: distanceLabel,
    },
    {
      label: '时长',
      value: current.durationMin !== null ? String(current.durationMin) : DASH,
      unit: 'min',
    },
    {
      label: '能耗',
      value:
        current.metrics.consumptionWhKm !== null
          ? formatNumber(toDisplayConsumption(current.metrics.consumptionWhKm, unit), 0)
          : DASH,
      unit: consumptionUnitLabel(unit),
    },
    {
      label: '最高速',
      value:
        current.speedMaxKmh !== null
          ? formatNumber(toDisplaySpeed(current.speedMaxKmh, unit), 0)
          : DASH,
      unit: speedLabel,
    },
    {
      label: '平均速度',
      value: averageSpeed !== null ? formatNumber(toDisplaySpeed(averageSpeed, unit), 1) : DASH,
      unit: speedLabel,
    },
    {
      label: '耗电',
      value: current.energyKwh !== null ? formatNumber(current.energyKwh, 2) : DASH,
      unit: 'kWh',
    },
    {
      label: '爬升 / 下降',
      value: `${current.ascentM ?? DASH} / ${current.descentM ?? DASH}`,
      unit: 'm',
    },
    {
      label: '电量变化',
      value: `${current.startBatteryLevel ?? DASH} → ${current.endBatteryLevel ?? DASH}`,
      unit: '%',
    },
  ];
  return values;
});

const activeChart = computed(() => CHART_META[chartMode.value]);

const series = computed(() => {
  const current = props.detail;
  if (!current) return [];
  const field = activeChart.value.field;
  return [
    {
      values: current.series.map((point) => point[field]),
      color: activeChart.value.color,
      area: true,
    },
  ];
});

const xLabels = computed(() => {
  const current = props.detail;
  if (!current || current.series.length === 0) return [];
  const durationSec = current.series[current.series.length - 1]?.tSec ?? 0;
  return [0, 0.25, 0.5, 0.75, 1].map((fraction) => {
    const minutes = Math.round((durationSec * fraction) / 60);
    return `${minutes}′`;
  });
});

const chartMetrics = computed(() => {
  const current = props.detail;
  if (!current || current.series.length === 0)
    return { peakNote: '', unit: activeChart.value.unit };
  const field = activeChart.value.field;
  let maxValue: number | null = null;
  let minValue: number | null = null;
  for (const point of current.series) {
    const value = point[field];
    if (value === null) continue;
    if (maxValue === null || value > maxValue) maxValue = value;
    if (minValue === null || value < minValue) minValue = value;
  }
  if (maxValue === null) return { peakNote: '', unit: activeChart.value.unit };
  const unit = activeChart.value.unit;
  if (chartMode.value === 'power' && minValue !== null && minValue < 0) {
    return {
      peakNote: `峰值 ${formatNumber(maxValue, 1)} kW · 最低 ${formatNumber(minValue, 1)} kW`,
      unit,
    };
  }
  return {
    peakNote: `峰值 ${formatNumber(maxValue, activeChart.value.precision)} ${unit}`,
    unit,
  };
});

const chartLegendText = computed(() => {
  switch (chartMode.value) {
    case 'speed':
      return '车速';
    case 'power':
      return '电池功率 kW（放电为正 · 回收为负）';
    case 'battery':
      return '电池电量 %';
    case 'elevation':
      return '海拔 m';
    default:
      return '';
  }
});

const chartColorVar = computed(() => `var(--${activeChart.value.color})`);

const driving = computed(() => props.detail?.driving ?? null);
const scoreColor = computed(() => {
  const score = driving.value?.score ?? null;
  if (score === null) return 'var(--text)';
  if (score >= 85) return 'var(--green)';
  if (score >= 70) return 'var(--amber)';
  return 'var(--accent-2)';
});
const drivingRatio = computed(() => {
  const current = driving.value;
  if (!current) return { overspeed: '—', idle: '—' };
  return {
    overspeed:
      current.overspeedRatioPct !== null ? formatNumber(current.overspeedRatioPct, 1) : '—',
    idle: current.idleRatioPct !== null ? formatNumber(current.idleRatioPct, 1) : '—',
  };
});

/** 能量流拆解（ADR-0016）：基于功率积分，按行驶 / 驻车空调 / 电池加热 / 其他驻车 / 回收呈现 */
const flow = computed(() => {
  const breakdown = props.detail?.energyBreakdown ?? null;
  if (!breakdown || breakdown.dischargeKwh <= 0) return null;
  const total = breakdown.dischargeKwh;
  const pct = (value: number): string => formatNumber((value / total) * 100, 1);
  const rows = [
    {
      key: 'driving',
      label: '行驶耗电',
      kwh: breakdown.drivingKwh,
      color: 'var(--accent)',
      pct: pct(breakdown.drivingKwh),
    },
    {
      key: 'climate',
      label: '驻车空调',
      kwh: breakdown.parkingClimateKwh,
      color: 'var(--blue)',
      pct: pct(breakdown.parkingClimateKwh),
    },
    {
      key: 'heater',
      label: '电池加热',
      kwh: breakdown.heaterKwh,
      color: 'var(--amber)',
      pct: pct(breakdown.heaterKwh),
    },
    {
      key: 'other',
      label: '其他驻车',
      kwh: breakdown.otherParkingKwh,
      color: 'var(--text-3)',
      pct: pct(breakdown.otherParkingKwh),
    },
  ].filter((row) => row.kwh > 0);
  return {
    total,
    rows,
    regenKwh: breakdown.regenKwh,
    regenPct: pct(breakdown.regenKwh),
    estimated: props.detail?.sampled ?? false,
  };
});

/* ---------------------------- 行程标注（app.drive_annotations） ---------------------------- */

const annotationOpen = ref(false);
const hasAnnotation = computed(() => {
  const current = props.detail;
  return Boolean(current && (current.tags.length > 0 || current.note));
});
const annotationDesc =
  '标注保存在 app.drive_annotations（app schema），不会修改 TeslaMate 原表；标签可在行程列表筛选。';
const annotationFields = computed<SheetField[]>(() => {
  const current = props.detail;
  return [
    {
      id: 'tags',
      label: '标签（逗号或顿号分隔，最多 8 个）',
      value: current?.tags.join('，') ?? '',
      inputmode: 'text',
      placeholder: '例如 通勤，高速，周末',
    },
    {
      id: 'note',
      label: '备注（可选）',
      value: current?.note ?? '',
      inputmode: 'text',
      placeholder: '例如 雨天 · 胎压偏低',
    },
  ];
});

function openAnnotation(): void {
  annotationOpen.value = true;
}

async function submitAnnotation(values: Record<string, string>): Promise<void> {
  const current = props.detail;
  if (!current) return;
  const tags = (values.tags ?? '')
    .split(/[,，、;；\s]+/)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 8);
  const noteRaw = (values.note ?? '').trim();
  try {
    await putDriveAnnotation(current.id, {
      carId: current.carId,
      tags,
      note: noteRaw === '' ? null : noteRaw,
    });
    toast.show(tags.length > 0 || noteRaw !== '' ? '标注已保存' : '已清除标注');
    annotationOpen.value = false;
    emit('refresh');
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '标注保存失败');
  }
}

async function clearAnnotation(): Promise<void> {
  const current = props.detail;
  if (!current) return;
  try {
    await deleteDriveAnnotation(current.id, current.carId);
    toast.show('已清除标注');
    emit('refresh');
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '清除标注失败');
  }
}

/* ---------------------------- 同路线历史 ---------------------------- */

const similarState = useAsyncData<DriveSimilarResponse>(() =>
  getDriveSimilar(props.detail?.id as number, props.detail?.carId as number, 8),
);
const similar = computed(() => {
  const data = similarState.data.value;
  const current = props.detail;
  if (!data || !current || data.sourceDriveId !== current.id) return null;
  return data;
});

watch(
  () => props.detail?.id,
  (id) => {
    if (id) void similarState.run();
  },
  { immediate: true },
);

function displayDistance(km: number | null): string {
  if (km === null) return DASH;
  const unit = appStore.distanceUnit;
  return `${formatNumber(toDisplayDistance(km, unit), 1)} ${distanceUnitLabel(unit)}`;
}

function displayConsumption(value: number | null): string {
  if (value === null) return DASH;
  const unit = appStore.distanceUnit;
  return `${formatNumber(toDisplayConsumption(value, unit), 0)} ${consumptionUnitLabel(unit)}`;
}

function similarMeta(item: DriveSimilarItem): string {
  return `${displayDistance(item.distanceKm)} · ${item.durationMin ?? DASH} min · ${displayConsumption(item.consumptionWhKm)}`;
}

function openSimilar(id: number): void {
  emit('open-drive', id);
}

const note = computed(() => {
  const current = props.detail;
  if (!current) return '';
  const elevations = current.series
    .map((point) => point.elevationM)
    .filter((value): value is number => value !== null);
  const firstElevation = elevations[0];
  const lastElevation = elevations[elevations.length - 1];
  const elevationText =
    firstElevation !== undefined && lastElevation !== undefined
      ? `海拔 ${firstElevation} → ${lastElevation} m；`
      : '海拔数据缺失；';
  const climateText =
    current.climateUsed === true
      ? '空调开启'
      : current.climateUsed === false
        ? '空调关闭'
        : '空调状态未知';
  const regenText =
    current.metrics.regenRatioPct !== null
      ? `回收占比 ${formatNumber(current.metrics.regenRatioPct, 1)}%`
      : '回收占比 —';
  const displayText =
    current.metrics.displayWhKm !== null
      ? `表显能耗 ${formatNumber(current.metrics.displayWhKm, 1)} Wh/km`
      : '表显能耗 —';
  const estimatedText = current.metrics.tripKwh.estimated ? '；耗电为估算值' : '';
  const sampledText = current.sampled ? '；采样点已抽稀' : '';
  const drivingText =
    current.driving && current.driving.movingSec > 0
      ? `；急加速 ${current.driving.hardAccelCount} 处 / 急刹 ${current.driving.hardBrakeCount} 处（地图：黄=急加速，红=急刹）`
      : '';
  return `${elevationText}${climateText}；${regenText}；${displayText}${estimatedText}${sampledText}${drivingText}。`;
});
</script>

<template>
  <article class="card c7 detail-card" :class="{ open }">
    <div class="detail-mobile-hd">
      <button class="detail-back" type="button" aria-label="返回行程列表" @click="emit('close')">
        <AppIcon name="arrow-l" />
      </button>
      <h4>行程详情</h4>
      <BaseTag v-if="detail" :tone="tag.tone">{{ tag.label }}</BaseTag>
    </div>

    <div v-if="loading && !detail" class="rows">
      <div class="sk" style="height: 34px; margin-bottom: 14px" />
      <div class="sk" style="height: 96px; margin-bottom: 14px" />
      <div class="sk" style="height: 210px" />
    </div>

    <template v-else-if="detail">
      <div class="detail-hd">
        <div>
          <div class="detail-route">
            {{ detail.startAddress ?? '未知起点' }}
            <AppIcon name="arrow-r" />
            {{ detail.endAddress ?? '未知终点' }}
          </div>
          <div class="detail-sub">
            {{ formatDateTimeRange(detail.startDate, detail.endDate) }} · {{ durationText }}
          </div>
        </div>
        <BaseTag :tone="tag.tone">{{ tag.label }}</BaseTag>
      </div>

      <div class="annot-bar">
        <template v-if="hasAnnotation">
          <BaseTag v-for="driveTag in detail.tags" :key="driveTag" tone="info">{{
            driveTag
          }}</BaseTag>
          <span v-if="detail.note" class="annot-note">{{ detail.note }}</span>
        </template>
        <span v-else class="annot-empty">尚未添加标签或备注</span>
        <span class="annot-actions">
          <BaseButton size="small" variant="ghost" icon="edit" @click="openAnnotation">
            {{ hasAnnotation ? '编辑标注' : '添加标注' }}
          </BaseButton>
          <BaseButton
            v-if="hasAnnotation"
            size="small"
            variant="ghost"
            icon="trash"
            @click="clearAnnotation"
          >
            清除
          </BaseButton>
        </span>
      </div>

      <div class="detail-metrics">
        <div v-for="item in metrics" :key="item.label">
          <label>{{ item.label }}</label>
          <b
            >{{ item.value }}<span>{{ item.unit }}</span></b
          >
        </div>
      </div>

      <div v-if="driving && driving.movingSec > 0" class="driving-strip">
        <div class="driving-score">
          <div class="lbl">驾驶评分</div>
          <div class="score-value">
            <b :style="{ color: scoreColor }">{{ driving.score ?? DASH }}</b>
            <span>/ 100</span>
          </div>
        </div>
        <div class="driving-stats">
          <div>
            <label>急加速</label>
            <b>{{ driving.hardAccelCount }}<span>次</span></b>
          </div>
          <div>
            <label>急刹</label>
            <b>{{ driving.hardBrakeCount }}<span>次</span></b>
          </div>
          <div>
            <label>超速占比</label>
            <b>{{ drivingRatio.overspeed }}<span>%</span></b>
          </div>
          <div>
            <label>怠速占比</label>
            <b>{{ drivingRatio.idle }}<span>%</span></b>
          </div>
        </div>
      </div>

      <div v-if="flow" class="energy-flow">
        <div class="ef-hd">
          <span class="lbl">能量流拆解</span>
          <span class="card-meta"
            >放电 {{ formatNumber(flow.total, 2) }} kWh{{ flow.estimated ? ' · 估算' : '' }}</span
          >
        </div>
        <div class="ef-bar" aria-hidden="true">
          <i
            v-for="row in flow.rows"
            :key="row.key"
            :style="{ background: row.color, flexGrow: row.kwh }"
          />
        </div>
        <div class="ef-rows">
          <div v-for="row in flow.rows" :key="row.key" class="ef-row">
            <span class="ef-name"><i :style="{ background: row.color }" />{{ row.label }}</span>
            <b>{{ formatNumber(row.kwh, 2) }} kWh</b>
            <small>{{ row.pct }}%</small>
          </div>
          <div v-if="flow.regenKwh > 0" class="ef-row regen">
            <span class="ef-name"><i style="background: var(--green)" />能量回收</span>
            <b>-{{ formatNumber(flow.regenKwh, 2) }} kWh</b>
            <small>占放电 {{ flow.regenPct }}%</small>
          </div>
        </div>
      </div>

      <TrackMap
        :track="detail.track"
        :start-label="detail.startAddress"
        :end-label="detail.endAddress"
        :point-count="detail.trackPointCount"
        :events="detail.driving?.events ?? []"
      />

      <div class="detail-chart-hd">
        <h4>{{ activeChart.title }}</h4>
        <BaseSeg v-model="chartMode" :options="chartOptions" />
      </div>
      <CurveChart
        :series="series"
        :x-labels="xLabels"
        :unit="chartMetrics.unit"
        :precision="activeChart.precision"
        :height="140"
        empty-title="暂无曲线数据"
        empty-text="该行程没有可用的位置采样点。"
      />
      <div class="legend">
        <span><i :style="{ background: chartColorVar }" />{{ chartLegendText }}</span>
        <span v-if="chartMetrics.peakNote" class="right">{{ chartMetrics.peakNote }}</span>
      </div>
      <p class="mini-note">{{ note }}</p>

      <section class="similar-sec">
        <div class="similar-hd">
          <h4>同路线历史</h4>
          <span>{{ similar ? `${similar.total} 段` : '' }}</span>
        </div>
        <p v-if="similarState.loading.value && !similar" class="mini-note">正在查找同路线行程…</p>
        <div v-else-if="similar && similar.items.length > 0" class="similar-list">
          <button
            v-for="item in similar.items"
            :key="item.id"
            type="button"
            class="similar-row"
            @click="openSimilar(item.id)"
          >
            <span class="sim-main">
              <b>{{ formatDateTime(item.startDate) }}</b>
              <small>{{ similarMeta(item) }}</small>
            </span>
            <BaseTag :tone="item.sameRoute ? 'info' : 'plain'">
              {{ item.sameRoute ? '同路线' : '部分路段' }}
            </BaseTag>
            <AppIcon name="chev-r" />
          </button>
        </div>
        <p v-else-if="similar && similar.items.length === 0" class="mini-note">
          暂无同路线历史（按起终点地址匹配，最多展示 8 段）。
        </p>
      </section>
    </template>

    <BaseEmptyBox v-else title="选择一段行程">
      点击左侧任意行程查看轨迹、海拔与曲线。
    </BaseEmptyBox>

    <BaseSheet
      v-model:open="annotationOpen"
      :title="`行程标注 · #${detail?.id ?? ''}`"
      :desc="annotationDesc"
      :fields="annotationFields"
      ok-text="保存"
      @confirm="submitAnnotation"
    />
  </article>
</template>

<style scoped>
.driving-strip {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: 16px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--inset);
}
.driving-score {
  flex: 0 0 auto;
  padding-right: 18px;
  border-right: 1px solid var(--line);
}
.driving-score .lbl {
  margin-bottom: 6px;
}
.score-value {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}
.score-value b {
  font-size: 30px;
  font-weight: 600;
  letter-spacing: -0.04em;
  line-height: 1;
}
.score-value span {
  font-size: 11px;
  color: var(--text-3);
}
.driving-stats {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px 12px;
}
.driving-stats label {
  display: block;
  font-size: 10.5px;
  font-weight: 650;
  letter-spacing: 0.08em;
  color: var(--text-3);
  margin-bottom: 5px;
}
.driving-stats b {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.driving-stats b span {
  font-size: 10.5px;
  color: var(--text-3);
  margin-left: 3px;
  font-weight: 500;
}
.energy-flow {
  margin-top: 14px;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--inset);
}
.ef-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}
.ef-bar {
  display: flex;
  height: 8px;
  border-radius: 99px;
  overflow: hidden;
  gap: 2px;
  background: var(--inset-2);
}
.ef-bar i {
  display: block;
  min-width: 4px;
  border-radius: 99px;
}
.ef-rows {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 16px;
  margin-top: 12px;
}
.ef-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.ef-name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-2);
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}
.ef-name i {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  flex: 0 0 7px;
}
.ef-row b {
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
}
.ef-row small {
  color: var(--text-3);
  font-size: 11px;
  white-space: nowrap;
  min-width: 44px;
  text-align: right;
}
.ef-row.regen b {
  color: var(--green);
}
@media (max-width: 950px) {
  .ef-rows {
    grid-template-columns: minmax(0, 1fr);
  }
}
.annot-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--inset);
}
.annot-note {
  font-size: 12px;
  color: var(--text-2);
  line-height: 1.5;
  word-break: break-word;
}
.annot-empty {
  font-size: 12px;
  color: var(--text-3);
}
.annot-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
}
.similar-sec {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}
.similar-hd {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 6px;
}
.similar-hd h4 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}
.similar-hd span {
  font-size: 11.5px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.similar-list {
  display: flex;
  flex-direction: column;
}
.similar-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 0;
  border: 0;
  border-bottom: 1px solid var(--line);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.similar-row:last-child {
  border-bottom: 0;
}
.similar-row .ic {
  flex: 0 0 auto;
  color: var(--text-3);
}
.sim-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sim-main b {
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.sim-main small {
  font-size: 11.5px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@media (max-width: 950px) {
  .driving-strip {
    flex-wrap: wrap;
    gap: 12px;
  }
  .driving-score {
    border-right: 0;
    padding-right: 0;
    display: flex;
    align-items: baseline;
    gap: 10px;
  }
  .driving-score .lbl {
    margin-bottom: 0;
  }
  .driving-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
  }
}
</style>
