<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { formatNumber } from '../../utils/format';

const props = withDefaults(
  defineProps<{
    values: ReadonlyArray<number>;
    labels?: ReadonlyArray<string>;
    unit?: string;
    color?: 'accent' | 'blue' | 'green' | 'amber';
    height?: number;
    avg?: number | null;
    sparse?: boolean;
    precision?: number;
    emptyTitle?: string;
    emptyText?: string;
  }>(),
  {
    labels: () => [],
    unit: '',
    color: 'accent',
    height: 180,
    avg: null,
    sparse: false,
    precision: 1,
    emptyTitle: '暂无数据',
    emptyText: '完成一次同步后即可查看趋势。',
  },
);

const container = ref<HTMLDivElement | null>(null);
const width = ref(0);
const hoverIndex = ref<number | null>(null);
const gradientId = useId();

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

const colorVar = computed(() => `var(--${props.color})`);
const hasData = computed(() => props.values.length > 0 && props.values.some((value) => value > 0));
const padT = 16;
const padB = 22;
const innerH = computed(() => Math.max(10, props.height - padT - padB));
const base = computed(() => padT + innerH.value);
const count = computed(() => props.values.length);
const maxValue = computed(() => {
  const candidates = [...props.values, ...(props.avg !== null ? [props.avg] : []), 0];
  return Math.max(...candidates) * 1.16 || 1;
});
const slot = computed(() => width.value / Math.max(1, count.value));
const barWidth = computed(() =>
  props.sparse ? Math.min(slot.value * 0.56, 10) : Math.min(slot.value * 0.42, 24),
);

interface BarShape {
  path: string;
  x: number;
  y: number;
  value: number;
}

const bars = computed<BarShape[]>(() =>
  props.values.map((value, index) => {
    const height = Math.max(2, (value / maxValue.value) * innerH.value);
    const w = barWidth.value;
    const x = slot.value * index + (slot.value - w) / 2;
    const y = base.value - height;
    const r = Math.min(5, w / 2, height / 2);
    const path =
      height <= r + 0.6
        ? `M${x} ${y}h${w}v${height}h${-w}z`
        : `M${x} ${base.value}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}V${base.value}Z`;
    return { path, x, y, value };
  }),
);

const avgY = computed(() =>
  props.avg !== null ? padT + innerH.value - (props.avg / maxValue.value) * innerH.value : null,
);

const labelStep = computed(() => {
  if (props.sparse) return 3;
  if (slot.value < 36) return 3;
  if (slot.value < 38) return 2;
  return 1;
});

const visibleLabels = computed(() => {
  const last = count.value - 1;
  return props.labels
    .map((label, index) => ({ label, index }))
    .filter(({ label, index }) => {
      if (!label) return false;
      if (index % labelStep.value !== 0 && index !== last) return false;
      if (index !== last && labelStep.value > 1 && index > last - 2) return false;
      return true;
    });
});

const gridLines = computed(() => [0, 0.5, 1].map((f) => padT + innerH.value * f));

function onPointerMove(event: PointerEvent): void {
  if (!container.value || count.value === 0) return;
  const rect = container.value.getBoundingClientRect();
  if (rect.width === 0) return;
  const fraction = (event.clientX - rect.left) / rect.width;
  hoverIndex.value = Math.max(0, Math.min(count.value - 1, Math.floor(fraction * count.value)));
}

function onPointerLeave(): void {
  hoverIndex.value = null;
}

const tipStyle = computed(() => {
  if (hoverIndex.value === null) return {};
  const index = hoverIndex.value;
  const value = props.values[index] ?? 0;
  const cx = slot.value * index + slot.value / 2;
  return {
    left: `${Math.max(46, Math.min(width.value - 46, cx))}px`,
    top: `${Math.max(20, base.value - (value / maxValue.value) * innerH.value)}px`,
  };
});

const hoveredValue = computed(() =>
  hoverIndex.value === null ? null : (props.values[hoverIndex.value] ?? 0),
);
const hoveredLabel = computed(() =>
  hoverIndex.value === null
    ? ''
    : (props.labels[hoverIndex.value] ?? `第 ${hoverIndex.value + 1} 项`),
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
          <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" :style="{ stopColor: colorVar, stopOpacity: 0.96 }" />
            <stop offset="100%" :style="{ stopColor: colorVar, stopOpacity: 0.3 }" />
          </linearGradient>
        </defs>
        <line
          v-for="line in gridLines"
          :key="line"
          x1="0"
          :y1="line"
          :x2="width"
          :y2="line"
          style="stroke: var(--chart-grid)"
          stroke-width="1"
        />
        <rect
          v-if="hoverIndex !== null"
          :x="slot * hoverIndex"
          :y="padT"
          :width="slot"
          :height="innerH"
          rx="8"
          :style="{ fill: colorVar }"
          opacity="0.06"
        />
        <path
          v-for="(bar, index) in bars"
          :key="index"
          :d="bar.path"
          :fill="`url(#${gradientId})`"
          :opacity="
            hoverIndex === null ? (bar.value === 0 ? 0.25 : 1) : index === hoverIndex ? 1 : 0.28
          "
          :style="{
            transformBox: 'fill-box',
            transformOrigin: 'center bottom',
            animation: 'barGrow .55s cubic-bezier(.22,.61,.36,1) both',
            animationDelay: `${index * 16}ms`,
          }"
        />
        <line
          v-if="avgY !== null"
          x1="0"
          :y1="avgY"
          :x2="width"
          :y2="avgY"
          style="stroke: var(--text-3)"
          stroke-width="1"
          stroke-dasharray="3 5"
          stroke-opacity="0.8"
        />
        <text
          v-for="item in visibleLabels"
          :key="item.index"
          :x="Math.min(width - 2, Math.max(2, slot * item.index + slot / 2))"
          :y="height - 5"
          text-anchor="middle"
          font-size="10"
          style="fill: var(--chart-axis)"
          font-family="Manrope, Noto Sans SC, sans-serif"
        >
          {{ item.label }}
        </text>
      </svg>
      <span v-if="unit" class="ax-unit">{{ unit }}</span>
      <div class="tip" :class="{ on: hoverIndex !== null }" :style="tipStyle">
        <em>{{ hoveredLabel }}</em>
        <b>{{ hoveredValue === null ? '' : formatNumber(hoveredValue, precision) }}</b>
        {{ unit }}
      </div>
    </template>
  </div>
</template>
