<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import type { DriveTrackPoint } from '@tesla-insight/shared';
import {
  computeGeoBounds,
  projectWithBounds,
  type GeoPoint,
  type ProjectedPoint,
} from '../../utils/geo';
import { useMapConfig } from '../../composables/use-map-config';
import { useToast } from '../../composables/use-toast';
import {
  cssVar,
  loadAmapScript,
  wgsToGcjLngLat,
  wgsToGcjPath,
  type AmapCircleMarker,
  type AmapMapInstance,
  type AmapOverlay,
  type AmapPolyline,
} from '../../composables/use-amap';
import { useAppStore } from '../../stores/app.store';
import AppIcon from '../base/AppIcon.vue';
import BaseEmptyBox from '../base/BaseEmptyBox.vue';
import BaseSeg from '../base/BaseSeg.vue';

interface TrackMapEvent {
  kind: 'accel' | 'brake';
  latitude: number | null;
  longitude: number | null;
}

const props = withDefaults(
  defineProps<{
    track: ReadonlyArray<DriveTrackPoint>;
    startLabel?: string | null;
    endLabel?: string | null;
    pointCount: number;
    /** 驾驶事件打点（急加速 / 急刹），与轨迹共享投影边界 */
    events?: ReadonlyArray<TrackMapEvent>;
  }>(),
  { startLabel: null, endLabel: null, events: () => [] },
);

const VIEW_W = 600;
const VIEW_H = 210;
const PADDING = 34;
const PLAYBACK_TICK_MS = 80;
const PLAYBACK_DURATION_MS = 8000;
const gradientId = useId();
const gridId = useId();

const bounds = computed(() =>
  computeGeoBounds(
    props.track.map((point) => ({ latitude: point.latitude, longitude: point.longitude })),
  ),
);

const projected = computed(() =>
  projectWithBounds(
    props.track.map((point) => ({ latitude: point.latitude, longitude: point.longitude })),
    bounds.value,
    VIEW_W,
    VIEW_H,
    PADDING,
  ),
);

interface ProjectedEvent extends ProjectedPoint {
  kind: 'accel' | 'brake';
}

const projectedEvents = computed<ProjectedEvent[]>(() => {
  if (!bounds.value) return [];
  const valid: Array<{ kind: 'accel' | 'brake'; point: GeoPoint }> = [];
  for (const event of props.events) {
    if (event.latitude === null || event.longitude === null) continue;
    valid.push({
      kind: event.kind,
      point: { latitude: event.latitude, longitude: event.longitude },
    });
  }
  const points = projectWithBounds(
    valid.map((item) => item.point),
    bounds.value,
    VIEW_W,
    VIEW_H,
    PADDING,
  );
  return valid.map((item, index) => ({
    kind: item.kind,
    x: points[index]?.x ?? VIEW_W / 2,
    y: points[index]?.y ?? VIEW_H / 2,
  }));
});

const hasTrack = computed(() => projected.value.length >= 2);

/** 点少时用平滑曲线，点多时用折线 */
function buildPath(pts: ReadonlyArray<ProjectedPoint>): string {
  if (pts.length < 2) return '';
  if (pts.length > 120) {
    return pts
      .map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
      .join(' ');
  }
  const tension = 0.17;
  const first = pts[0]!;
  let d = `M${first.x.toFixed(1)} ${first.y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) * tension;
    const c1y = p1.y + (p2.y - p0.y) * tension;
    const c2x = p2.x - (p3.x - p1.x) * tension;
    const c2y = p2.y - (p3.y - p1.y) * tension;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

const pathD = computed(() => buildPath(projected.value));

const startPoint = computed(() => projected.value[0] ?? null);
const endPoint = computed(() => projected.value[projected.value.length - 1] ?? null);

const startText = computed(() => ({
  x: Math.min(VIEW_W - 150, Math.max(10, (startPoint.value?.x ?? 0) - 6)),
  y:
    (startPoint.value?.y ?? 0) > VIEW_H - 22
      ? (startPoint.value?.y ?? 0) - 12
      : (startPoint.value?.y ?? 0) + 20,
  label: `起 · ${truncate(props.startLabel ?? '起点')}`,
}));

const endText = computed(() => ({
  x: Math.max(150, Math.min(VIEW_W - 10, (endPoint.value?.x ?? 0) + 6)),
  y: (endPoint.value?.y ?? 0) < 20 ? (endPoint.value?.y ?? 0) + 24 : (endPoint.value?.y ?? 0) - 12,
  label: `终 · ${truncate(props.endLabel ?? '终点')}`,
}));

function truncate(label: string, max = 14): string {
  return label.length > max ? `${label.slice(0, max)}…` : label;
}

/* ---------------------------- 轨迹回放 ---------------------------- */

const cursor = ref(0);
const playing = ref(false);
const playbackColor = ref<'speed' | 'power'>('speed');
const colorOptions = [
  { value: 'speed', label: '速度' },
  { value: 'power', label: '功率' },
];
let timer: ReturnType<typeof setInterval> | null = null;

const maxIndex = computed(() => Math.max(0, projected.value.length - 1));
const currentPoint = computed(
  () => projected.value[Math.min(cursor.value, maxIndex.value)] ?? null,
);
const currentRaw = computed(
  () => props.track[Math.min(cursor.value, Math.max(0, props.track.length - 1))] ?? null,
);

function segmentColor(point: DriveTrackPoint): string {
  if (playbackColor.value === 'power') {
    const power = point.powerKw;
    if (power === null) return 'var(--text-3)';
    if (power < -5) return 'var(--green)';
    if (power < 20) return 'var(--blue)';
    if (power < 60) return 'var(--amber)';
    return 'var(--accent-2)';
  }
  const speed = point.speedKmh;
  if (speed === null) return 'var(--text-3)';
  if (speed < 30) return 'var(--text-3)';
  if (speed < 60) return 'var(--blue)';
  if (speed < 90) return 'var(--green)';
  if (speed < 120) return 'var(--amber)';
  return 'var(--accent-2)';
}

interface ColoredSegment {
  key: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
}

/** 已行驶路段按速度 / 功率着色 */
const coloredSegments = computed<ColoredSegment[]>(() => {
  const pts = projected.value;
  const nodes = props.track;
  const end = Math.min(cursor.value, pts.length - 1);
  const segments: ColoredSegment[] = [];
  for (let index = 0; index < end; index += 1) {
    const from = pts[index];
    const to = pts[index + 1];
    const node = nodes[index + 1] ?? nodes[index];
    if (!from || !to || !node) continue;
    segments.push({
      key: index,
      x1: from.x,
      y1: from.y,
      x2: to.x,
      y2: to.y,
      stroke: segmentColor(node),
    });
  }
  return segments;
});

const timeText = computed(() => {
  const tSec = currentRaw.value?.tSec ?? 0;
  const minutes = Math.floor(tSec / 60);
  const seconds = Math.floor(tSec % 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
});
const speedText = computed(() => {
  const value = currentRaw.value?.speedKmh ?? null;
  return value === null ? '— km/h' : `${Math.round(value)} km/h`;
});
const powerText = computed(() => {
  const value = currentRaw.value?.powerKw ?? null;
  return value === null ? '— kW' : `${value.toFixed(1)} kW`;
});

function stopPlayback(): void {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
  playing.value = false;
}

function togglePlayback(): void {
  if (!hasTrack.value) return;
  if (playing.value) {
    stopPlayback();
    return;
  }
  if (cursor.value >= maxIndex.value) cursor.value = 0;
  playing.value = true;
  const total = Math.max(1, props.track.length);
  const step = Math.max(1, Math.round((total * PLAYBACK_TICK_MS) / PLAYBACK_DURATION_MS));
  timer = setInterval(() => {
    const next = cursor.value + step;
    if (next >= maxIndex.value) {
      cursor.value = maxIndex.value;
      stopPlayback();
    } else {
      cursor.value = next;
    }
  }, PLAYBACK_TICK_MS);
}

function onSeek(event: Event): void {
  const target = event.target as HTMLInputElement;
  const parsed = Number(target.value);
  if (!Number.isFinite(parsed)) return;
  stopPlayback();
  cursor.value = Math.min(maxIndex.value, Math.max(0, Math.round(parsed)));
}

/* ---------------------------- 高德地图底图（可选，ADR-0011） ---------------------------- */

const appStore = useAppStore();
const toast = useToast();
const { config: mapConfig, amapAvailable, load: loadMapConfig } = useMapConfig();
const mapModeOptions = [
  { value: 'schematic', label: '示意底图' },
  { value: 'amap', label: '高德地图' },
];
const mapModeModel = computed<string>({
  get: () => (appStore.mapProvider === 'amap' && amapAvailable.value ? 'amap' : 'schematic'),
  set: (value) => {
    if (value === 'amap') {
      if (!amapAvailable.value) {
        toast.show('未配置高德地图 Key（AMAP_WEB_KEY），保持离线示意底图');
        return;
      }
      appStore.setMapProvider('amap');
    } else {
      appStore.setMapProvider('schematic');
    }
  },
});
const useAmapMode = computed(
  () => appStore.mapProvider === 'amap' && amapAvailable.value && hasTrack.value,
);
const amapWrap = ref<HTMLDivElement | null>(null);
let amapInstance: AmapMapInstance | null = null;
let amapOverlays: AmapOverlay[] = [];
let amapTraveled: AmapPolyline | null = null;
let amapCurrent: AmapCircleMarker | null = null;
let amapRenderToken = 0;

function destroyAmap(): void {
  if (amapInstance) amapInstance.destroy();
  amapInstance = null;
  amapOverlays = [];
  amapTraveled = null;
  amapCurrent = null;
}

function syncAmapCursor(): void {
  if (!amapInstance) return;
  const index = Math.min(cursor.value, Math.max(0, props.track.length - 1));
  const point = props.track[index];
  if (!point) return;
  amapCurrent?.setCenter?.(wgsToGcjLngLat(point));
  if (amapTraveled) {
    const path = wgsToGcjPath(props.track.slice(0, index + 1));
    amapTraveled.setPath?.(path.length > 0 ? path : [wgsToGcjLngLat(point)]);
  }
}

async function renderAmap(): Promise<void> {
  const token = ++amapRenderToken;
  destroyAmap();
  if (!useAmapMode.value) return;
  try {
    if (!mapConfig.value) await loadMapConfig();
    if (!mapConfig.value?.amapKey) return;
    await loadAmapScript(mapConfig.value);
    await nextTick();
    if (token !== amapRenderToken) return;
    const container = amapWrap.value;
    const AMap = window.AMap;
    if (!container || !AMap) return;

    const map = new AMap.Map(container, {
      zoom: 14,
      viewMode: '2D',
      mapStyle: 'amap://styles/dark',
      resizeEnable: true,
    });
    amapInstance = map;
    const coords = wgsToGcjPath(props.track);
    if (coords.length >= 2) {
      const base = new AMap.Polyline({
        path: coords,
        strokeColor: cssVar('--line-2', '#3a3f47'),
        strokeWeight: 5,
        strokeOpacity: 0.95,
        lineJoin: 'round',
        lineCap: 'round',
        zIndex: 10,
      });
      const traveled = new AMap.Polyline({
        path: [coords[0] as [number, number]],
        strokeColor: cssVar('--accent', '#ff5a4e'),
        strokeWeight: 6,
        strokeOpacity: 1,
        lineJoin: 'round',
        lineCap: 'round',
        zIndex: 20,
      });
      map.add([base, traveled]);
      amapOverlays.push(base, traveled);
      amapTraveled = traveled;
    }

    const start = props.track[0];
    const end = props.track[props.track.length - 1];
    if (start) {
      const marker = new AMap.CircleMarker({
        center: wgsToGcjLngLat(start),
        radius: 7,
        strokeColor: cssVar('--green', '#3ecf8e'),
        strokeWeight: 3,
        fillColor: cssVar('--bg-elev', '#141414'),
        fillOpacity: 1,
        zIndex: 30,
      });
      map.add(marker);
      amapOverlays.push(marker);
    }
    if (end) {
      const marker = new AMap.CircleMarker({
        center: wgsToGcjLngLat(end),
        radius: 7,
        strokeColor: cssVar('--accent', '#ff5a4e'),
        strokeWeight: 3,
        fillColor: cssVar('--bg-elev', '#141414'),
        fillOpacity: 1,
        zIndex: 30,
      });
      map.add(marker);
      amapOverlays.push(marker);
    }
    for (const event of props.events) {
      if (event.latitude === null || event.longitude === null) continue;
      const marker = new AMap.CircleMarker({
        center: wgsToGcjLngLat({ latitude: event.latitude, longitude: event.longitude }),
        radius: 5,
        strokeColor: cssVar('--bg-elev', '#141414'),
        strokeWeight: 1.5,
        fillColor: cssVar(
          event.kind === 'accel' ? '--amber' : '--accent-2',
          event.kind === 'accel' ? '#f5a524' : '#ff7a59',
        ),
        fillOpacity: 0.95,
        zIndex: 32,
      });
      map.add(marker);
      amapOverlays.push(marker);
    }
    const currentStart = props.track[Math.min(cursor.value, props.track.length - 1)];
    if (currentStart) {
      const marker = new AMap.CircleMarker({
        center: wgsToGcjLngLat(currentStart),
        radius: 8,
        strokeColor: cssVar('--accent-2', '#ff7a59'),
        strokeWeight: 3,
        fillColor: cssVar('--bg-elev', '#141414'),
        fillOpacity: 1,
        zIndex: 40,
      });
      map.add(marker);
      amapOverlays.push(marker);
      amapCurrent = marker;
    }
    map.setFitView(amapOverlays);
    syncAmapCursor();
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '高德地图加载失败');
    appStore.setMapProvider('schematic');
  }
}

watch(
  () => props.track,
  () => {
    stopPlayback();
    cursor.value = 0;
    void renderAmap();
  },
);

watch(cursor, () => syncAmapCursor());
watch(useAmapMode, () => {
  void renderAmap();
});
watch(
  () => appStore.mapProvider,
  () => {
    void renderAmap();
  },
);

onMounted(() => {
  void (async () => {
    await loadMapConfig();
    if (useAmapMode.value) await renderAmap();
  })();
});

onBeforeUnmount(() => {
  stopPlayback();
  amapRenderToken += 1;
  destroyAmap();
});
</script>

<template>
  <div class="track-map">
    <div v-if="hasTrack" class="map-mode">
      <BaseSeg v-model="mapModeModel" :options="mapModeOptions" />
      <span class="map-mode-note">
        {{
          amapAvailable
            ? '在线底图 · 高德 JS API 2.0（WGS84→GCJ-02 仅渲染）'
            : '未配置 AMAP_WEB_KEY · 离线示意底图'
        }}
      </span>
    </div>
    <div class="map-box">
      <BaseEmptyBox v-if="!hasTrack" title="暂无轨迹采样">
        该行程没有可用的位置采样点，指标仍基于行程汇总数据计算。
      </BaseEmptyBox>
      <template v-else>
        <svg
          v-if="!useAmapMode"
          :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`"
          role="img"
          aria-label="行程轨迹图"
        >
          <defs>
            <pattern :id="gridId" width="30" height="30" patternUnits="userSpaceOnUse">
              <path d="M30 0H0v30" fill="none" style="stroke: var(--chart-grid)" stroke-width="1" />
            </pattern>
            <linearGradient :id="gradientId" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" style="stop-color: var(--accent-2)" />
              <stop offset="100%" style="stop-color: var(--accent)" />
            </linearGradient>
          </defs>
          <rect :width="VIEW_W" :height="VIEW_H" :fill="`url(#${gridId})`" />
          <path
            :d="pathD"
            fill="none"
            style="stroke: var(--accent)"
            stroke-opacity="0.14"
            stroke-width="14"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <path
            :d="pathD"
            fill="none"
            :stroke="`url(#${gradientId})`"
            stroke-opacity="0.35"
            stroke-width="3.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <line
            v-for="segment in coloredSegments"
            :key="segment.key"
            :x1="segment.x1"
            :y1="segment.y1"
            :x2="segment.x2"
            :y2="segment.y2"
            :style="{ stroke: segment.stroke }"
            stroke-width="3.2"
            stroke-linecap="round"
          />
          <circle
            v-for="(event, index) in projectedEvents"
            :key="`${event.kind}-${index}`"
            :cx="event.x"
            :cy="event.y"
            r="9"
            :style="{ fill: event.kind === 'accel' ? 'var(--amber)' : 'var(--accent-2)' }"
            opacity="0.2"
          />
          <circle
            v-for="(event, index) in projectedEvents"
            :key="`dot-${event.kind}-${index}`"
            :cx="event.x"
            :cy="event.y"
            r="4"
            :style="{ fill: event.kind === 'accel' ? 'var(--amber)' : 'var(--accent-2)' }"
            stroke-width="1.6"
            style="stroke: var(--bg-elev)"
          />
          <circle
            v-if="startPoint"
            :cx="startPoint.x"
            :cy="startPoint.y"
            r="6.5"
            style="fill: var(--bg-elev); stroke: var(--green)"
            stroke-width="3"
          />
          <circle
            v-if="endPoint"
            :cx="endPoint.x"
            :cy="endPoint.y"
            r="6.5"
            style="fill: var(--bg-elev); stroke: var(--accent)"
            stroke-width="3"
          />
          <circle
            v-if="currentPoint"
            :cx="currentPoint.x"
            :cy="currentPoint.y"
            r="11"
            style="fill: var(--accent)"
            opacity="0.22"
          />
          <circle
            v-if="currentPoint"
            :cx="currentPoint.x"
            :cy="currentPoint.y"
            r="6"
            style="fill: var(--bg-elev); stroke: var(--accent-2)"
            stroke-width="2.6"
          />
          <text :x="startText.x" :y="startText.y" style="fill: var(--chart-axis)" font-size="10">
            {{ startText.label }}
          </text>
          <text
            :x="endText.x"
            :y="endText.y"
            style="fill: var(--chart-axis)"
            font-size="10"
            text-anchor="end"
          >
            {{ endText.label }}
          </text>
        </svg>
        <div v-else ref="amapWrap" class="amap-wrap" aria-label="高德地图轨迹"></div>

        <div class="playback" role="group" aria-label="轨迹回放">
          <button
            type="button"
            class="playback-btn"
            :aria-label="playing ? '暂停回放' : '播放轨迹'"
            @click="togglePlayback"
          >
            <AppIcon :name="playing ? 'pause' : 'play'" />
          </button>
          <input
            class="playback-range"
            type="range"
            min="0"
            :max="maxIndex"
            step="1"
            :value="cursor"
            aria-label="轨迹回放进度"
            @input="onSeek"
          />
          <span class="playback-stat"> {{ timeText }} · {{ speedText }} · {{ powerText }} </span>
          <BaseSeg v-model="playbackColor" :options="colorOptions" />
        </div>

        <template v-if="!useAmapMode">
          <div class="map-tag">GPS 采样轨迹 · WGS84</div>
          <div class="map-tag right">{{ pointCount.toLocaleString('en-US') }} 个定位点</div>
        </template>
      </template>
    </div>
  </div>
</template>

<style scoped>
.track-map {
  margin: 18px 0 4px;
}
.map-mode {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  margin-bottom: 8px;
}
.map-mode-note {
  font-size: 11px;
  color: var(--text-3);
  line-height: 1.4;
}
.map-box {
  margin: 0;
  padding-bottom: 22px;
}
.amap-wrap {
  width: 100%;
  height: 260px;
  background: var(--inset);
}
.playback {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
  flex-wrap: wrap;
}
.playback-btn {
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: var(--inset);
  color: var(--text);
  cursor: pointer;
  transition:
    border-color 0.2s var(--ease),
    color 0.2s var(--ease);
}
.playback-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.playback-range {
  flex: 1 1 140px;
  min-width: 100px;
  accent-color: var(--accent);
  height: 4px;
  cursor: pointer;
}
.playback-stat {
  flex: 0 0 auto;
  font-size: 11.5px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
