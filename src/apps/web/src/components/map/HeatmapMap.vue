<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import type { HeatmapCell } from '@tesla-insight/shared';
import { useMapConfig } from '../../composables/use-map-config';
import { useToast } from '../../composables/use-toast';
import {
  cssVar,
  loadAmapScript,
  wgsToGcjLngLat,
  type AmapMapInstance,
  type AmapOverlay,
} from '../../composables/use-amap';
import { useAppStore } from '../../stores/app.store';
import { computeGeoBounds, projectWithBounds } from '../../utils/geo';
import BaseEmptyBox from '../base/BaseEmptyBox.vue';
import BaseSeg from '../base/BaseSeg.vue';

const props = defineProps<{
  cells: ReadonlyArray<HeatmapCell>;
  gridDeg: number;
  totalSamples: number;
}>();

const VIEW_W = 600;
const VIEW_H = 280;
const PADDING = 24;
const gridId = useId();
const appStore = useAppStore();
const toast = useToast();
const { config: mapConfig, amapAvailable, load: loadMapConfig } = useMapConfig();

const hasData = computed(() => props.cells.length > 0);
const bounds = computed(() => computeGeoBounds(props.cells));
const projected = computed(() =>
  projectWithBounds(props.cells, bounds.value, VIEW_W, VIEW_H, PADDING),
);
const maxSamples = computed(() =>
  props.cells.reduce((max, cell) => Math.max(max, cell.samples), 1),
);

/** 稀疏网格先画、高密度网格后画（叠加在上层），大小与不透明度按 log(samples) 缩放 */
const dots = computed(() => {
  const denominator = Math.log1p(maxSamples.value);
  return props.cells
    .map((cell, index) => {
      const position = projected.value[index];
      const ratio = Math.log1p(cell.samples) / denominator;
      return {
        key: `${cell.latitude}-${cell.longitude}`,
        x: position?.x ?? 0,
        y: position?.y ?? 0,
        radius: 1.8 + ratio * 9,
        opacity: 0.14 + ratio * 0.5,
      };
    })
    .reverse();
});

/* ---------------------------- 高德地图底图（可选，ADR-0011） ---------------------------- */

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
  () => appStore.mapProvider === 'amap' && amapAvailable.value && hasData.value,
);
const amapWrap = ref<HTMLDivElement | null>(null);
const amapLoading = ref(false);
let amapInstance: AmapMapInstance | null = null;
let amapOverlays: AmapOverlay[] = [];
let amapRenderToken = 0;

function destroyAmap(): void {
  if (amapInstance) amapInstance.destroy();
  amapInstance = null;
  amapOverlays = [];
}

async function renderAmap(): Promise<void> {
  const token = ++amapRenderToken;
  destroyAmap();
  if (!useAmapMode.value) return;
  try {
    if (!mapConfig.value) await loadMapConfig();
    if (!mapConfig.value?.amapKey) return;
    amapLoading.value = true;
    await loadAmapScript(mapConfig.value);
    await nextTick();
    if (token !== amapRenderToken) return;
    const container = amapWrap.value;
    const AMap = window.AMap;
    if (!container || !AMap) return;

    const map = new AMap.Map(container, {
      zoom: 12,
      viewMode: '2D',
      mapStyle: 'amap://styles/dark',
      resizeEnable: true,
    });
    amapInstance = map;
    const denominator = Math.log1p(maxSamples.value);
    const fillColor = cssVar('--accent', '#ff5a4e');
    for (const cell of props.cells) {
      const ratio = Math.log1p(cell.samples) / denominator;
      const marker = new AMap.CircleMarker({
        center: wgsToGcjLngLat({ latitude: cell.latitude, longitude: cell.longitude }),
        radius: 2 + ratio * 10,
        strokeWeight: 0,
        fillColor,
        fillOpacity: 0.12 + ratio * 0.45,
        bubble: true,
        zIndex: Math.round(ratio * 100),
      });
      amapOverlays.push(marker);
    }
    if (amapOverlays.length > 0) {
      map.add(amapOverlays);
      map.setFitView(amapOverlays);
    } else {
      map.setFitView();
    }
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '高德地图加载失败');
    appStore.setMapProvider('schematic');
  } finally {
    amapLoading.value = false;
  }
}

watch(useAmapMode, () => {
  void renderAmap();
});
watch(
  () => props.cells,
  () => {
    if (useAmapMode.value) void renderAmap();
  },
);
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
  amapRenderToken += 1;
  destroyAmap();
});
</script>

<template>
  <div class="heatmap-map">
    <div v-if="hasData" class="map-mode">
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
      <BaseEmptyBox v-if="!hasData" title="暂无位置采样">
        该时间范围内没有可用于热力聚合的经纬度采样。
      </BaseEmptyBox>
      <template v-else>
        <svg
          v-if="!useAmapMode"
          :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`"
          role="img"
          aria-label="全量轨迹热力图"
        >
          <defs>
            <pattern :id="gridId" width="30" height="30" patternUnits="userSpaceOnUse">
              <path d="M30 0H0v30" fill="none" style="stroke: var(--chart-grid)" stroke-width="1" />
            </pattern>
          </defs>
          <rect :width="VIEW_W" :height="VIEW_H" :fill="`url(#${gridId})`" />
          <circle
            v-for="dot in dots"
            :key="dot.key"
            :cx="dot.x"
            :cy="dot.y"
            :r="dot.radius"
            :opacity="dot.opacity"
            style="fill: var(--accent)"
          />
        </svg>
        <div v-else ref="amapWrap" class="amap-wrap" aria-label="高德地图热力图">
          <span v-if="amapLoading" class="amap-loading">正在加载高德地图…</span>
        </div>
        <template v-if="!useAmapMode">
          <div class="map-tag">全量轨迹热力 · WGS84 · 网格 {{ gridDeg }}°（≈200 m）</div>
          <div class="map-tag right">
            {{ cells.length }} 个网格 · {{ totalSamples.toLocaleString('en-US') }} 条采样
          </div>
        </template>
      </template>
    </div>
  </div>
</template>

<style scoped>
.heatmap-map .map-box {
  margin-top: 8px;
}
.map-mode {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
}
.map-mode-note {
  font-size: 11px;
  color: var(--text-3);
  line-height: 1.4;
}
.amap-wrap {
  position: relative;
  width: 100%;
  height: 300px;
  background: var(--inset);
}
.amap-loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 12px;
  color: var(--text-3);
  pointer-events: none;
}
</style>
