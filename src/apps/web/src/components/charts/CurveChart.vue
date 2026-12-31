<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { formatNumber } from '../../utils/format';
import type { CurveColor, CurveSeries } from './chart.types';

const props = withDefaults(
  defineProps<{
    series: ReadonlyArray<CurveSeries>;
    xLabels?: ReadonlyArray<string>;
    unit?: string;
    height?: number;
    precision?: number;
    emptyTitle?: string;
    emptyText?: string;
  }>(),
  {
    xLabels: () => [],
    unit: '',
    height: 150,
    precision: 1,
    emptyTitle: '暂无曲线数据',
    emptyText: '完成一次同步后即可查看趋势。',
  },
);

const firstColorVar = computed(() => COLOR_VARS[props.series[0]?.color ?? 'accent']);

const COLOR_VARS: Record<CurveColor, string> = {
  accent: 'var(--accent)',
  blue: 'var(--blue)',
  green: 'var(--green)',
  amber: 'var(--amber)',
};

const container = ref<HTMLDivElement | null>(null);
const width = ref(0);
const hoverIndex = ref<number | null>(null);
const gradientPrefix = useId();

let observer: ResizeObserver | null = null;
onMounted(() => {
  if (!container.value) return;
  width.value = container.value.clientWidth;
  observer = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (entry) width.value = Math.round(entry.contentRect.width);
  });
  observer.observe(container.value);
});
onBeforeUnmount(() => observer?.disconnect());

const pointCount = computed(() =>
  props.series.reduce((max, item) => Math.max(max, item.values.length), 0),
);

const hasData = computed(() => {
  if (props.series.length === 0) return false;
  let finite = 0;
  for (const item of props.series) {
    for (const value of item.values) if (value !== null && Number.isFinite(value)) finite += 1;
  }
  return finite >= 2;
});

const padT = 12;
const padL = 9;
const padR = 9;
const padB = computed(() => (props.xLabels.length > 0 ? 20 : 8));
const innerH = computed(() => Math.max(10, props.height - padT - padB.value));
const innerW = computed(() => Math.max(10, width.value - padL - padR));
const base = computed(() => padT + innerH.value);

const domain = computed(() => {
  let dmax = -Infinity;
  let dmin = Infinity;
  for (const item of props.series) {
    for (const value of item.values) {
      if (value === null || !Number.isFinite(value)) continue;
      if (value > dmax) dmax = value;
      if (value < dmin) dmin = value;
    }
  }
  if (!Number.isFinite(dmax) || !Number.isFinite(dmin)) return { yMin: 0, yMax: 1 };
  if (dmin < 0) {
    return { yMin: dmin * 1.1, yMax: Math.max(dmax * 1.12, 1) };
  }
  if (dmax > 0 && (dmax - dmin) / dmax < 0.25) {
    const span = dmax - dmin || 1;
    return { yMin: Math.max(0, dmin - span * 0.9), yMax: dmax + span * 0.9 };
  }
  return { yMin: 0, yMax: dmax * 1.12 || 1 };
});

function xAt(index: number): number {
  const n = pointCount.value;
  return n <= 1 ? padL + innerW.value / 2 : padL + (index / (n - 1)) * innerW.value;
}

function yAt(value: number): number {
  const { yMin, yMax } = domain.value;
  return padT + innerH.value - ((value - yMin) / (yMax - yMin || 1)) * innerH.value;
}

/** 原型同款平滑曲线（三次贝塞尔，tension 0.17） */
function smoothPath(points: ReadonlyArray<readonly [number, number]>): string {
  if (points.length === 0) return '';
  const first = points[0];
  if (!first) return '';
  if (points.length < 3) {
    return points
      .map((point, index) => `${index ? 'L' : 'M'}${point[0].toFixed(2)} ${point[1].toFixed(2)}`)
      .join(' ');
  }
  const tension = 0.17;
  let d = `M${first[0].toFixed(2)} ${first[1].toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) * tension;
    const c1y = p1[1] + (p2[1] - p0[1]) * tension;
    const c2x = p2[0] - (p3[0] - p1[0]) * tension;
    const c2y = p2[1] - (p3[1] - p1[1]) * tension;
    d += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return d;
}

interface RenderSeries {
  key: number;
  colorVar: string;
  linePath: string;
  areaPath: string | null;
  gradientId: string;
  lastPoint: [number, number] | null;
  smallDots: Array<[number, number]>;
}

const renderSeries = computed<RenderSeries[]>(() => {
  const n = pointCount.value;
  return props.series.map((item, seriesIndex) => {
    // 连续非空段：null 处断开曲线
    const segments: Array<Array<[number, number]>> = [];
    let current: Array<[number, number]> = [];
    item.values.forEach((value, index) => {
      if (value === null || !Number.isFinite(value)) {
        if (current.length > 0) segments.push(current);
        current = [];
      } else {
        current.push([xAt(index), yAt(value)]);
      }
    });
    if (current.length > 0) segments.push(current);

    const linePath = segments
      .filter((segment) => segment.length > 0)
      .map((segment) => smoothPath(segment))
      .join(' ');

    let areaPath: string | null = null;
    const firstSegment = segments[0];
    if (item.area && segments.length === 1 && firstSegment && firstSegment.length >= 4 && n >= 4) {
      const d = smoothPath(firstSegment);
      areaPath = `${d} L ${xAt(n - 1).toFixed(2)} ${base.value} L ${xAt(0).toFixed(2)} ${base.value} Z`;
    }

    const lastSegment = segments[segments.length - 1];
    const lastPoint =
      lastSegment && lastSegment.length > 0 ? (lastSegment[lastSegment.length - 1] ?? null) : null;
    const smallDots = n <= 6 ? segments.flatMap((segment) => segment) : [];

    return {
      key: seriesIndex,
      colorVar: COLOR_VARS[item.color ?? 'accent'],
      linePath,
      areaPath,
      gradientId: `${gradientPrefix}-${seriesIndex}`,
      lastPoint,
      smallDots,
    };
  });
});

const gridLines = computed(() => [0, 1 / 3, 2 / 3, 1].map((f) => padT + innerH.value * f));

const xLabelItems = computed(() => {
  const labels = props.xLabels;
  return labels.map((label, index) => ({
    label,
    index,
    x: labels.length === 1 ? width.value / 2 : padL + (index / (labels.length - 1)) * innerW.value,
    anchor: index === 0 ? 'start' : index === labels.length - 1 ? 'end' : 'middle',
  }));
});

function onPointerMove(event: PointerEvent): void {
  if (!container.value || pointCount.value === 0) return;
  const rect = container.value.getBoundingClientRect();
  if (rect.width === 0) return;
  const fraction = (event.clientX - rect.left) / rect.width;
  const xp = Math.max(0, Math.min(1, (fraction * width.value - padL) / innerW.value));
  hoverIndex.value = Math.round(xp * (pointCount.value - 1));
}

function onPointerLeave(): void {
  hoverIndex.value = null;
}

const hoverValue = computed<number | null>(() => {
  if (hoverIndex.value === null) return null;
  const first = props.series[0];
  const value = first?.values[hoverIndex.value];
  return value === null || value === undefined || !Number.isFinite(value) ? null : value;
});

const hoverX = computed(() => (hoverIndex.value === null ? 0 : xAt(hoverIndex.value)));
const hoverY = computed(() => (hoverValue.value === null ? 0 : yAt(hoverValue.value)));

const tipStyle = computed(() => {
  if (hoverIndex.value === null || hoverValue.value === null) return {};
  return {
    left: `${Math.max(40, Math.min(width.value - 40, hoverX.value))}px`,
    top: `${Math.max(18, hoverY.value)}px`,
  };
});

const hoverExtra = computed(() => {
  if (hoverIndex.value === null) return '';
  const parts: string[] = [];
  for (let index = 1; index < props.series.length; index += 1) {
    const item = props.series[index];
    const value = item?.values[hoverIndex.value];
    if (item && value !== null && value !== undefined && Number.isFinite(value)) {
      parts.push(` · ${item.label ?? ''} ${formatNumber(value, props.precision)}`);
    }
  }
  return parts.join('');
});

const hoverLabel = computed(() =>
  hoverIndex.value === null ? '' : (props.xLabels[hoverIndex.value] ?? ''),
);
</script>

<template>
  <div
    ref="container"
    class="chart"
    :style="{ height: `${height}px` }"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <div v-if="!hasData" class="chart-empty" :style="{ height: `${height}px` }">
      <b>{{ emptyTitle }}</b>
      <span>{{ emptyText }}</span>
    </div>
    <template v-else>
      <svg :viewBox="`0 0 ${width} ${height}`" :height="height" width="100%" role="img">
        <defs>
          <linearGradient
            v-for="item in renderSeries"
            :id="item.gradientId"
            :key="item.gradientId"
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" :style="{ stopColor: item.colorVar, stopOpacity: 0.26 }" />
            <stop offset="100%" :style="{ stopColor: item.colorVar, stopOpacity: 0 }" />
          </linearGradient>
        </defs>
        <line
          v-for="line in gridLines"
          :key="line"
          :x1="padL"
          :y1="line"
          :x2="width - padR"
          :y2="line"
          style="stroke: var(--chart-grid)"
          stroke-width="1"
        />
        <template v-for="item in renderSeries" :key="item.key">
          <path v-if="item.areaPath" :d="item.areaPath" :fill="`url(#${item.gradientId})`" />
          <path
            :d="item.linePath"
            fill="none"
            :stroke="item.colorVar"
            stroke-width="2.2"
            stroke-linejoin="round"
            stroke-linecap="round"
            :style="{
              strokeDasharray: 1400,
              strokeDashoffset: 1400,
              animation: 'lineIn 1s cubic-bezier(.22,.61,.36,1) both',
            }"
          />
          <circle
            v-for="(dot, dotIndex) in item.smallDots"
            :key="dotIndex"
            :cx="dot[0]"
            :cy="dot[1]"
            r="2.7"
            :fill="item.colorVar"
            style="stroke: var(--bg-elev)"
            stroke-width="1.8"
          />
          <circle
            v-if="item.lastPoint"
            :cx="item.lastPoint[0]"
            :cy="item.lastPoint[1]"
            r="3.2"
            :fill="item.colorVar"
            style="stroke: var(--bg-elev)"
            stroke-width="2"
          />
        </template>
        <text
          v-for="item in xLabelItems"
          :key="item.index"
          :x="Math.min(width - 2, Math.max(2, item.x))"
          :y="height - 4"
          :text-anchor="item.anchor"
          fill="var(--chart-axis)"
          font-size="10"
          font-family="Manrope, Noto Sans SC, sans-serif"
        >
          {{ item.label }}
        </text>
        <line
          v-if="hoverIndex !== null"
          :x1="hoverX"
          :y1="padT"
          :x2="hoverX"
          :y2="base"
          style="stroke: var(--text-3)"
          stroke-width="1"
          stroke-dasharray="3 3"
          opacity="0.45"
        />
        <circle
          v-if="hoverIndex !== null && hoverValue !== null"
          :cx="hoverX"
          :cy="hoverY"
          r="3.6"
          :style="{ fill: firstColorVar, stroke: 'var(--bg-elev)' }"
          stroke-width="2"
        />
      </svg>
      <div
        class="tip"
        :class="{ on: hoverIndex !== null && hoverValue !== null }"
        :style="tipStyle"
      >
        <em v-if="hoverLabel">{{ hoverLabel }}</em>
        <b>{{ hoverValue === null ? '' : formatNumber(hoverValue, precision) }}</b>
        {{ unit }}{{ hoverExtra }}
      </div>
    </template>
  </div>
</template>
