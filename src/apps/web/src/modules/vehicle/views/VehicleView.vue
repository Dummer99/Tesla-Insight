<script setup lang="ts">
import { computed, onMounted, reactive, ref, useId, watch } from 'vue';
import type {
  CarStatusResponse,
  CommandCatalogItem,
  CommandCatalogResponse,
  CommandLogsResponse,
  StayPointClusterItem,
  StayPointsResponse,
} from '@tesla-insight/shared';
import { getCarStatus } from '../../../api/car.api';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseAnchorNav from '../../../components/base/BaseAnchorNav.vue';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import BaseSkeleton from '../../../components/base/BaseSkeleton.vue';
import BaseStateCard from '../../../components/base/BaseStateCard.vue';
import BaseSeg from '../../../components/base/BaseSeg.vue';
import BaseSheet from '../../../components/base/BaseSheet.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import type { SheetField } from '../../../components/base/base.types';
import HeatmapMap from '../../../components/map/HeatmapMap.vue';
import PageHeader from '../../../components/base/PageHeader.vue';
import { useAsyncData } from '../../../composables/use-async-data';
import { usePageHeader } from '../../../composables/use-page-header';
import { usePolling } from '../../../composables/use-polling';
import { useToast } from '../../../composables/use-toast';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { toAmapCoordinates } from '../../../utils/geo';
import { formatClock, formatDateTime, formatMonthDay, lastDaysRangeIso } from '../../../utils/time';
import {
  distanceUnitLabel,
  temperatureUnitLabel,
  toDisplayDistance,
  toDisplayTemperature,
} from '../../../utils/units';
import { executeCommand, getCommandCatalog, getCommandLogs } from '../api/command.api';
import {
  getChargingPlaces,
  getFrequentPlaces,
  getHeatmap,
  getRegions,
  getStayPoints,
  nameStayPoint,
} from '../api/vehicle.api';

interface LocationBundle {
  heatmap: Awaited<ReturnType<typeof getHeatmap>>;
  places: Awaited<ReturnType<typeof getFrequentPlaces>>;
  regions: Awaited<ReturnType<typeof getRegions>>;
  chargingPlaces: Awaited<ReturnType<typeof getChargingPlaces>>;
  stayPoints: StayPointsResponse;
}

const appStore = useAppStore();
const toast = useToast();
const gridId = useId();

const statusState = useAsyncData<CarStatusResponse>(() =>
  getCarStatus(appStore.currentCarId as number),
);
type HeatmapRange = '7d' | '30d' | 'all';
const heatmapRange = ref<HeatmapRange>('all');
const heatmapRangeOptions = [
  { value: '7d', label: '近 7 天' },
  { value: '30d', label: '近 30 天' },
  { value: 'all', label: '全部' },
];

function heatmapRangeParams(): { from?: string; to?: string } {
  if (heatmapRange.value === 'all') return {};
  const range = lastDaysRangeIso(heatmapRange.value === '7d' ? 7 : 30);
  return { from: range.from, to: range.to };
}

const locationState = useAsyncData<LocationBundle>(async () => {
  const carId = appStore.currentCarId as number;
  const range = heatmapRangeParams();
  const [heatmap, places, regions, chargingPlaces, stayPoints] = await Promise.all([
    getHeatmap(carId, range.from, range.to),
    getFrequentPlaces(carId),
    getRegions(carId),
    getChargingPlaces(carId),
    getStayPoints(carId),
  ]);
  return { heatmap, places, regions, chargingPlaces, stayPoints };
});

interface CommandBundle {
  catalog: CommandCatalogResponse;
  logs: CommandLogsResponse;
}

const commandState = useAsyncData<CommandBundle>(async () => {
  const carId = appStore.currentCarId as number;
  const [catalog, logs] = await Promise.all([getCommandCatalog(carId), getCommandLogs(carId, 8)]);
  return { catalog, logs };
});
const catalog = computed(() => commandState.data.value?.catalog ?? null);
const commandLogs = computed(() => commandState.data.value?.logs.items ?? []);

const COMMAND_LABELS: Record<string, string> = {
  lock: '上锁',
  unlock: '解锁',
  climate_on: '开启空调',
  climate_off: '关闭空调',
  set_charge_limit: '设置充电上限',
  start_charging: '开始充电',
  stop_charging: '停止充电',
  flash: '闪灯找车',
  honk: '鸣笛',
};

const COMMAND_ICONS: Record<string, string> = {
  lock: 'lock',
  unlock: 'lock',
  climate_on: 'wind',
  climate_off: 'wind',
  set_charge_limit: 'battery',
  start_charging: 'bolt',
  stop_charging: 'bolt',
  flash: 'flag',
  honk: 'flag',
};

const commandSheet = reactive<{
  open: boolean;
  command: CommandCatalogItem | null;
  fields: SheetField[];
}>({ open: false, command: null, fields: [] });
const executing = ref(false);

const commandSheetDesc = computed(() => {
  const cmd = commandSheet.command;
  if (!cmd) return '';
  return `${cmd.description}。所有远程命令均经二次确认，执行结果与耗时写入 app.command_logs 审计。${
    cmd.dangerous ? '⚠ 危险命令：执行前会记录车辆当前状态。' : ''
  }`;
});

function openCommandSheet(command: CommandCatalogItem): void {
  if (!catalog.value?.enabled) return;
  commandSheet.command = command;
  commandSheet.fields =
    command.name === 'set_charge_limit'
      ? [{ id: 'limit', label: '充电上限（50–100 %）', value: '80', inputmode: 'numeric' }]
      : [];
  commandSheet.open = true;
}

async function confirmCommand(values: Record<string, string>): Promise<void> {
  const command = commandSheet.command;
  const carId = appStore.currentCarId;
  if (!command || !carId || executing.value) return;
  executing.value = true;
  try {
    const params =
      command.name === 'set_charge_limit' ? { limit: Number(values.limit) } : undefined;
    await executeCommand(carId, { command: command.name, params });
    toast.show(`命令已执行：${COMMAND_LABELS[command.name] ?? command.name}`);
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '命令执行失败');
  } finally {
    executing.value = false;
    await commandState.run();
  }
}

function logResultTone(result: string): 'info' | 'warn' {
  return result === 'success' ? 'info' : 'warn';
}

const navUrl = computed(() => {
  const pos = latest.value;
  if (!pos) return null;
  const amap = toAmapCoordinates({ latitude: pos.latitude, longitude: pos.longitude });
  return `https://uri.amap.com/marker?position=${amap.longitude.toFixed(6)},${amap.latitude.toFixed(6)}&name=${encodeURIComponent('车辆位置')}&coordinate=gaode&callnative=1`;
});

const car = computed(() => appStore.currentCar);
const status = computed(() => statusState.data.value);
const latest = computed(() => status.value?.latestPosition ?? null);
const bundle = computed(() => locationState.data.value);
const unit = computed(() => distanceUnitLabel(appStore.distanceUnit));

const modelTitle = computed(() => {
  const current = car.value;
  if (!current) return '车辆';
  const model = current.model ? `Model ${current.model}` : 'Tesla';
  return current.marketingName ? `${model} ${current.marketingName}` : model;
});
const subtitle = computed(() => {
  const current = car.value;
  if (!current) return '加载中…';
  const odo =
    current.odometerKm !== null
      ? `${formatNumber(Math.round(toDisplayDistance(current.odometerKm, appStore.distanceUnit)))} ${unit.value}`
      : DASH;
  return `${modelTitle.value} · ${odo}`;
});
const eyebrow = computed(
  () => `Vehicle · ${car.value?.model ? `Model ${car.value.model}` : 'Tesla'}`,
);
usePageHeader(() => ({ title: '车辆', subtitle: subtitle.value }));

const showSkeleton = computed(
  () =>
    (!appStore.carsLoaded || statusState.loading.value || locationState.loading.value) &&
    !status.value &&
    !bundle.value &&
    !statusState.error.value &&
    !locationState.error.value,
);
const showError = computed(
  () =>
    !showSkeleton.value &&
    !bundle.value &&
    Boolean(locationState.error.value ?? statusState.error.value),
);

const infoRows = computed(() => {
  const current = car.value;
  if (!current) return [];
  const days =
    current.dataStartDate && current.dataEndDate
      ? Math.max(
          1,
          Math.round(
            (new Date(current.dataEndDate).getTime() - new Date(current.dataStartDate).getTime()) /
              86_400_000,
          ),
        )
      : null;
  return [
    { label: '车型', value: modelTitle.value },
    { label: 'VIN', value: current.vinMasked },
    { label: '车机版本', value: status.value?.latestUpdateVersion ?? DASH },
    {
      label: '累计里程',
      value:
        current.odometerKm !== null
          ? `${formatNumber(Math.round(toDisplayDistance(current.odometerKm, appStore.distanceUnit)))} ${unit.value}`
          : DASH,
    },
    {
      label: '数据覆盖',
      value: `${days !== null ? `${days} 天` : DASH} · ${formatNumber(current.positionCount)} 条采样`,
    },
    {
      label: '数据区间',
      value:
        current.dataStartDate && current.dataEndDate
          ? `${formatMonthDay(current.dataStartDate)} – ${formatMonthDay(current.dataEndDate)}`
          : DASH,
    },
  ];
});

const positionMetrics = computed(() => {
  const pos = latest.value;
  const temperature =
    pos?.outsideTempC !== null && pos?.outsideTempC !== undefined
      ? `${formatNumber(toDisplayTemperature(pos.outsideTempC, appStore.temperatureUnit), 1)} ${temperatureUnitLabel(appStore.temperatureUnit)}`
      : DASH;
  const range = pos?.ratedRangeKm ?? pos?.estRangeKm ?? pos?.idealRangeKm ?? null;
  return {
    battery:
      pos?.batteryLevel !== null && pos?.batteryLevel !== undefined
        ? `${pos.batteryLevel} %`
        : '待采集',
    range:
      range !== null
        ? `${formatNumber(toDisplayDistance(range, appStore.distanceUnit), 1)} ${unit.value}`
        : DASH,
    temperature,
  };
});

const positionRows = computed(() => {
  const pos = latest.value;
  if (!pos) return [];
  return [
    { label: '最后采样', value: formatDateTime(pos.date) },
    { label: '坐标（WGS84）', value: `${pos.latitude.toFixed(4)}, ${pos.longitude.toFixed(4)}` },
    {
      label: '里程表',
      value:
        pos.odometerKm !== null
          ? `${formatNumber(Math.round(toDisplayDistance(pos.odometerKm, appStore.distanceUnit)))} ${unit.value}`
          : DASH,
    },
    { label: '空调', value: pos.isClimateOn === null ? DASH : pos.isClimateOn ? '开启' : '关闭' },
  ];
});

const places = computed(() => bundle.value?.places.items ?? []);
const placeMaxVisits = computed(() =>
  places.value.reduce((max, place) => Math.max(max, place.visits), 1),
);
const regions = computed(() => bundle.value?.regions.items ?? []);
const regionMaxTrips = computed(() =>
  regions.value.reduce((max, region) => Math.max(max, region.trips), 1),
);
const chargingPlaces = computed(() => bundle.value?.chargingPlaces.items ?? []);
const stayPoints = computed(() => bundle.value?.stayPoints ?? null);
const stayList = computed<StayPointClusterItem[]>(() => stayPoints.value?.items ?? []);

function dwellText(min: number): string {
  if (min >= 60) return `${formatNumber(min / 60, 1)} h`;
  return `${min} min`;
}

const stayEdit = ref<StayPointClusterItem | null>(null);
const staySaving = ref(false);
const staySheetOpen = computed<boolean>({
  get: () => stayEdit.value !== null,
  set: (open) => {
    if (!open) stayEdit.value = null;
  },
});
const stayFields = computed<SheetField[]>(() => [
  {
    id: 'name',
    label: '停留点名称',
    value: stayEdit.value?.name ?? '',
    inputmode: 'text',
    placeholder: '例如 家 / 公司 / 健身房',
  },
]);
const staySheetDesc = computed(() => {
  const cluster = stayEdit.value;
  if (!cluster) return '';
  const action = cluster.isNamed
    ? '将重命名已命中的 app 围栏（保留其半径与电价配置）。'
    : '将新建一个仅用于命名的 app 围栏（无电价配置）。';
  return `写入 app.charging_geofences 并复用为围栏名称，不修改 TeslaMate 公开表。${action} 质心 ${cluster.latitude.toFixed(5)}, ${cluster.longitude.toFixed(5)} · 半径 ${cluster.radiusM} m · ${cluster.visits} 次到访。`;
});

function openStayName(cluster: StayPointClusterItem): void {
  stayEdit.value = cluster;
}

async function submitStayName(values: Record<string, string>): Promise<void> {
  const cluster = stayEdit.value;
  const carId = appStore.currentCarId;
  const name = (values.name ?? '').trim();
  if (!cluster || !carId) return;
  if (!name) {
    toast.show('请填写名称');
    return;
  }
  if (staySaving.value) return;
  staySaving.value = true;
  try {
    await nameStayPoint({
      carId,
      geofenceId: cluster.geofenceId,
      name,
      latitude: cluster.latitude,
      longitude: cluster.longitude,
      radiusM: cluster.radiusM,
    });
    toast.show(cluster.geofenceId !== null ? '围栏名称已更新' : '已命名并保存到 app 围栏');
    stayEdit.value = null;
    await locationState.run();
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '命名失败');
  } finally {
    staySaving.value = false;
  }
}

const heatmapMeta = computed(() => {
  const heatmap = bundle.value?.heatmap;
  if (!heatmap) return '加载中…';
  return `${heatmap.cellCount} 个网格 · ${formatNumber(heatmap.totalSamples)} 条采样`;
});

const dataAccessOk = computed(() => !locationState.error.value);

function refreshStatus(): void {
  appStore.triggerSync();
  toast.show('已刷新车辆状态');
}

async function reload(): Promise<void> {
  if (!appStore.currentCarId) return;
  await Promise.all([statusState.run(), locationState.run(), commandState.run()]);
}

// 车况 30s 轮询（规范 §5.8：仅前台运行；服务端状态缓存 TTL 同为 30s）
usePolling(() => {
  if (appStore.currentCarId) void statusState.run();
}, 30_000);

watch(heatmapRange, () => {
  if (appStore.currentCarId) void locationState.run();
});

onMounted(() => {
  void (async () => {
    await appStore.loadCars();
    if (!appStore.currentCarId) return;
    await Promise.all([statusState.run(), locationState.run(), commandState.run()]);
  })();
});

watch(
  () => [appStore.currentCarId, appStore.syncTick],
  () => {
    if (appStore.currentCarId) {
      void statusState.run();
      void locationState.run();
      void commandState.run();
    }
  },
);

const sectionNav = [
  { id: 'sec-info', label: '信息' },
  { id: 'sec-position', label: '位置' },
  { id: 'sec-remote', label: '远程' },
  { id: 'sec-heatmap', label: '热力图' },
  { id: 'sec-stay', label: '停留点' },
  { id: 'sec-places', label: '常去' },
  { id: 'sec-regions', label: '足迹' },
  { id: 'sec-charge-places', label: '充电点' },
  { id: 'sec-access', label: '接入' },
];
</script>

<template>
  <section>
    <PageHeader :eyebrow="eyebrow" title="车辆" :subtitle="subtitle" />

    <BaseSkeleton v-if="showSkeleton" />
    <BaseStateCard
      v-else-if="showError"
      variant="error"
      title="车辆数据加载失败"
      :description="locationState.error.value ?? statusState.error.value ?? '请稍后重试。'"
      action-text="重试"
      @action="reload"
    />
    <BaseStateCard
      v-else-if="!appStore.carsLoaded || !appStore.currentCarId"
      variant="error"
      title="尚未连接车辆"
      description="请确认 TeslaMate 数据源可用后重试。"
      action-text="重试"
      @action="reload"
    />

    <template v-else>
      <BaseAnchorNav :items="sectionNav" />
      <div class="grid">
        <BaseCard id="sec-info" class="c5" title="车辆信息" meta="只读">
          <BaseRows :items="infoRows" />
          <p class="mini-note">
            以上字段全部来自 TeslaMate 的 cars / car_settings / positions 表（只读），不做任何推断。
          </p>
        </BaseCard>

        <BaseCard
          id="sec-position"
          class="c7"
          title="最后已知位置"
          :meta="latest ? `采样 ${formatClock(latest.date)}` : '暂无采样'"
        >
          <BaseTag v-if="status?.stale" tone="warn" style="margin-bottom: 14px">
            上游不可用 · 展示最后已知状态
          </BaseTag>
          <BaseTag v-else-if="status?.upstreamAvailable" tone="live" style="margin-bottom: 14px">
            TeslaMate API 实时
          </BaseTag>
          <div
            class="detail-metrics"
            style="
              grid-template-columns: repeat(3, minmax(0, 1fr));
              margin-top: 0;
              border-top: 0;
              padding-top: 0;
            "
          >
            <div>
              <label>电量</label>
              <b>{{ positionMetrics.battery }}</b>
            </div>
            <div>
              <label>表显续航</label>
              <b>{{ positionMetrics.range }}</b>
            </div>
            <div>
              <label>车外温度</label>
              <b>{{ positionMetrics.temperature }}</b>
            </div>
          </div>

          <div class="map-box" style="margin: 16px 0 0">
            <svg viewBox="0 0 600 180" aria-label="车辆位置示意">
              <defs>
                <pattern :id="gridId" width="30" height="30" patternUnits="userSpaceOnUse">
                  <path
                    d="M30 0H0v30"
                    fill="none"
                    style="stroke: var(--chart-grid)"
                    stroke-width="1"
                  />
                </pattern>
              </defs>
              <rect width="600" height="180" :fill="`url(#${gridId})`" />
              <path
                d="M0 118 C 90 112, 150 132, 230 120 S 380 86, 470 96 S 560 122, 600 112"
                fill="none"
                style="stroke: var(--line-2)"
                stroke-width="10"
                stroke-linecap="round"
              />
              <path
                d="M0 62 C 120 58, 190 76, 300 66 S 470 40, 600 48"
                fill="none"
                style="stroke: var(--line-2)"
                stroke-width="6"
                stroke-linecap="round"
              />
              <template v-if="latest">
                <circle cx="300" cy="96" r="22" style="fill: var(--accent)" opacity="0.14" />
                <circle
                  cx="300"
                  cy="96"
                  r="7"
                  style="fill: var(--accent); stroke: var(--bg-elev)"
                  stroke-width="3"
                />
              </template>
            </svg>
            <div class="map-tag bl">
              最后一条 positions 采样 · WGS84 · 示意底图（未接入在线瓦片）
            </div>
          </div>

          <BaseRows :items="positionRows" style="margin-top: 14px" />
          <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px">
            <BaseButton size="small" icon="refresh" @click="refreshStatus">刷新状态</BaseButton>
            <a
              v-if="navUrl"
              class="btn small"
              :href="navUrl"
              target="_blank"
              rel="noopener noreferrer"
              title="在外部地图中打开车辆位置（WGS84 → GCJ-02 仅用于导航链接）"
            >
              <AppIcon name="pin" />
              在高德地图打开
            </a>
          </div>
        </BaseCard>

        <BaseCard
          id="sec-remote"
          class="c12"
          title="远程控制"
          :meta="catalog?.enabled ? '已开启 · 二次确认 + 审计' : '未开启（只读）'"
        >
          <template v-if="catalog?.enabled">
            <div class="command-grid">
              <BaseButton
                v-for="command in catalog.commands"
                :key="command.name"
                size="small"
                :icon="COMMAND_ICONS[command.name] ?? 'bolt'"
                :title="command.description"
                :disabled="executing"
                @click="openCommandSheet(command)"
              >
                {{ COMMAND_LABELS[command.name] ?? command.name }}
                <span v-if="command.dangerous" class="danger-mark">!</span>
              </BaseButton>
            </div>
            <p class="mini-note">
              危险命令（标 ! 的解锁 / 闪灯 / 鸣笛）使用独立权限码并在执行前记录车辆状态；命令经
              TeslaMate HTTP API 下发（30s 超时、30s 幂等去重）。
            </p>
          </template>
          <template v-else>
            <BaseEmptyBox title="远程命令未开启">
              需配置 TESLAMATE_API_URL / TESLAMATE_API_TOKEN 并设置
              FEATURE_REMOTE_COMMAND=true。当前应用保持只读，仅展示命令能力清单与审计记录。
            </BaseEmptyBox>
            <div class="command-grid" style="margin-top: 12px">
              <BaseButton
                v-for="command in catalog?.commands ?? []"
                :key="command.name"
                size="small"
                :icon="COMMAND_ICONS[command.name] ?? 'bolt'"
                :title="command.description"
                :disabled="true"
              >
                {{ COMMAND_LABELS[command.name] ?? command.name }}
              </BaseButton>
            </div>
          </template>

          <div v-if="commandLogs.length > 0" style="margin-top: 14px">
            <div class="lbl" style="margin-bottom: 6px">最近审计</div>
            <div v-for="log in commandLogs" :key="log.id" class="chg-row static log-row">
              <span class="chg-icon" :class="log.result === 'success' ? '' : 'warn'">
                <AppIcon :name="log.result === 'success' ? 'check' : 'alert'" />
              </span>
              <span class="chg-main">
                <b>{{ COMMAND_LABELS[log.command] ?? log.command }} · {{ log.result }}</b>
                <small>
                  {{ formatDateTime(log.createdAt) }}
                  <template v-if="log.durationMs !== null"> · {{ log.durationMs }} ms</template>
                  <template v-if="log.errorCode"> · {{ log.errorCode }}</template>
                  · {{ log.actor }}
                </small>
              </span>
              <BaseTag :tone="logResultTone(log.result)">
                {{ log.result === 'success' ? '成功' : '未执行' }}
              </BaseTag>
            </div>
          </div>
          <p v-else class="mini-note">暂无命令执行记录。</p>
        </BaseCard>

        <BaseCard id="sec-heatmap" class="c12" title="全量轨迹热力图">
          <template #header-right>
            <div class="heatmap-hd">
              <span class="card-meta">{{ heatmapMeta }}</span>
              <BaseSeg v-model="heatmapRange" :options="heatmapRangeOptions" />
            </div>
          </template>
          <HeatmapMap
            v-if="bundle"
            :cells="bundle.heatmap.cells"
            :grid-deg="bundle.heatmap.gridDeg"
            :total-samples="bundle.heatmap.totalSamples"
          />
          <div class="legend">
            <span
              ><i style="background: var(--accent)" />采样密度（点越大越深表示停留/经过越密）</span
            >
            <span class="right">覆盖全部历史 · 服务端 200 m 网格聚合</span>
          </div>
        </BaseCard>

        <BaseCard
          id="sec-stay"
          class="c12"
          title="停留点聚类"
          :meta="
            stayPoints
              ? `${stayPoints.clusterCount} 个停留点 · 累计停留 ${dwellText(stayPoints.totalDwellMin)} · 半径 ${stayPoints.clusterRadiusM} m`
              : '加载中…'
          "
        >
          <template v-if="stayList.length > 0">
            <div class="stay-list">
              <div v-for="(cluster, index) in stayList" :key="cluster.id" class="stay-row">
                <span class="stay-rank">{{ index + 1 }}</span>
                <span class="stay-main">
                  <b>
                    {{ cluster.name }}
                    <BaseTag v-if="cluster.isNamed" tone="info">围栏命名</BaseTag>
                    <BaseTag v-else tone="plain">未命名</BaseTag>
                  </b>
                  <small>
                    {{ cluster.label
                    }}<template v-if="cluster.addressCount > 1">
                      等 {{ cluster.addressCount }} 个地址</template
                    >
                    · {{ cluster.visits }} 次到访 · 停留 {{ dwellText(cluster.dwellMin) }}
                    <template v-if="cluster.county || cluster.city">
                      · {{ [cluster.county, cluster.city].filter(Boolean).join(' · ') }}
                    </template>
                  </small>
                </span>
                <span class="stay-kpi">
                  <b>{{ cluster.latitude.toFixed(4) }}, {{ cluster.longitude.toFixed(4) }}</b>
                  <small>建议半径 {{ cluster.radiusM }} m</small>
                </span>
                <BaseButton size="small" variant="ghost" icon="edit" @click="openStayName(cluster)">
                  {{ cluster.isNamed ? '重命名' : '命名' }}
                </BaseButton>
              </div>
            </div>
            <p class="mini-note">
              按行程终点地址坐标聚类（并查集，半径 {{ stayPoints?.clusterRadiusM ?? 180 }} m，≥
              {{ stayPoints?.minVisits ?? 2 }} 次到访）并累计停留时长；命名写入
              app.charging_geofences 作为围栏名称复用，已命中的停留点直接显示围栏名称。
            </p>
          </template>
          <BaseEmptyBox v-else-if="stayPoints" title="暂无停留点">
            需要至少 2 次到访同一地点（坐标相距 ≤ 180 m）且地址带经纬度。
          </BaseEmptyBox>
          <p v-else class="mini-note">正在聚类停留点…</p>
        </BaseCard>

        <BaseCard id="sec-places" class="c6" title="常去地点" :meta="`${places.length} 个地点`">
          <template v-if="places.length > 0">
            <div class="place-list">
              <div v-for="place in places" :key="place.addressId" class="city">
                <b :title="place.label">{{ place.label }}</b>
                <div class="track">
                  <div
                    class="bar"
                    :style="{
                      width: `${Math.max(4, Math.round((place.visits / placeMaxVisits) * 100))}%`,
                    }"
                  />
                </div>
                <em>{{ place.visits }}</em>
              </div>
            </div>
            <p class="mini-note">
              按行程起终点地址聚合到访次数；{{ bundle?.places.totalVisits ?? 0 }}
              次到访。停留点聚类与命名见上方卡片（可复用 app 围栏）。
            </p>
          </template>
          <BaseEmptyBox v-else title="暂无地点数据">
            行程起终点没有关联到地址缓存（addresses）。
          </BaseEmptyBox>
        </BaseCard>

        <BaseCard id="sec-regions" class="c6" title="行政区足迹" :meta="`${regions.length} 个区县`">
          <template v-if="regions.length > 0">
            <div class="place-list">
              <div v-for="region in regions" :key="region.region" class="city">
                <b :title="region.region">{{ region.region }}</b>
                <div class="track">
                  <div
                    class="bar"
                    :style="{
                      width: `${Math.max(4, Math.round((region.trips / regionMaxTrips) * 100))}%`,
                    }"
                  />
                </div>
                <em>{{ region.trips }}</em>
              </div>
            </div>
            <p class="mini-note">
              按行程起点地址的区县统计（共
              {{ bundle?.regions.totalTrips ?? 0 }} 段）；条形为行程次数，悬停可看完整名称。
            </p>
          </template>
          <BaseEmptyBox v-else title="暂无行政区数据">
            行程起点没有关联到含行政区字段的地址。
          </BaseEmptyBox>
        </BaseCard>

        <BaseCard
          id="sec-charge-places"
          class="c6"
          title="充电地点"
          :meta="`${chargingPlaces.length} 处`"
        >
          <template v-if="chargingPlaces.length > 0">
            <div class="rows">
              <div v-for="place in chargingPlaces" :key="place.label" class="row">
                <span>{{ place.label }}</span>
                <b>{{ place.sessions }} 次 · {{ formatNumber(place.energyKwh, 2) }} kWh</b>
              </div>
            </div>
            <p class="mini-note">按 charging_processes.address_id 聚合（含进行中的充电记录）。</p>
          </template>
          <BaseEmptyBox v-else title="暂无充电地点">还没有关联到地址的充电记录。</BaseEmptyBox>
        </BaseCard>

        <BaseCard id="sec-access" class="c6" title="数据接入" meta="2 个通道">
          <div class="chg-row static">
            <span class="chg-icon"><AppIcon name="db" /></span>
            <span class="chg-main">
              <b>TeslaMate 数据库</b>
              <small>
                {{ formatNumber(car?.positionCount ?? 0) }} 条采样 ·
                {{ car?.driveCount ?? 0 }} 段行程 · 更新于
                {{ car?.dataEndDate ? formatClock(car.dataEndDate) : DASH }}
              </small>
            </span>
            <span class="chg-kpi">
              <b :style="{ color: dataAccessOk ? 'var(--green)' : 'var(--amber)' }">
                {{ dataAccessOk ? '已连接' : '异常' }}
              </b>
              <small>只读</small>
            </span>
          </div>
          <div class="chg-row static">
            <span class="chg-icon" :class="status?.upstreamAvailable ? '' : 'warn'">
              <AppIcon name="shield" />
            </span>
            <span class="chg-main">
              <b>TeslaMate HTTP API</b>
              <small>用于实时状态与远程命令（阶段三）；未配置时自动降级为最后已知状态</small>
            </span>
            <span class="chg-kpi">
              <b :style="{ color: status?.upstreamAvailable ? 'var(--green)' : 'var(--amber)' }">
                {{ status?.upstreamAvailable ? '已连接' : '未配置' }}
              </b>
              <small>可选</small>
            </span>
          </div>
          <p class="mini-note">
            数据底座只读：TeslaMate 的 public / private 表禁止任何写操作，衍生数据仅写入 app
            schema。
          </p>
        </BaseCard>
      </div>
    </template>

    <BaseSheet
      v-model:open="staySheetOpen"
      :title="`命名停留点 · ${stayEdit?.label ?? ''}`"
      :desc="staySheetDesc"
      :fields="stayFields"
      ok-text="保存"
      @confirm="submitStayName"
    />

    <BaseSheet
      v-model:open="commandSheet.open"
      :title="`确认执行：${commandSheet.command ? (COMMAND_LABELS[commandSheet.command.name] ?? commandSheet.command.name) : ''}`"
      :desc="commandSheetDesc"
      :fields="commandSheet.fields"
      ok-text="确认执行"
      :danger="commandSheet.command?.dangerous ?? false"
      @confirm="confirmCommand"
    />
  </section>
</template>

<style scoped>
.stay-list {
  display: flex;
  flex-direction: column;
}
.stay-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 0;
  border-bottom: 1px solid var(--line);
}
.stay-row:last-child {
  border-bottom: 0;
}
.stay-rank {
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
.stay-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.stay-main b {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
}
.stay-main small {
  font-size: 11.5px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
  line-height: 1.5;
}
.stay-kpi {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  font-variant-numeric: tabular-nums;
}
.stay-kpi b {
  font-size: 12px;
  font-weight: 600;
}
.stay-kpi small {
  font-size: 11px;
  color: var(--text-3);
}
@media (max-width: 950px) {
  .stay-row {
    flex-wrap: wrap;
  }
  .stay-kpi {
    order: 3;
    align-items: flex-start;
    width: 100%;
    flex-direction: row;
    gap: 8px;
  }
}
.place-list .city b {
  width: 112px;
  flex-basis: 112px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.command-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.danger-mark {
  display: inline-grid;
  place-items: center;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--amber-soft);
  color: var(--amber);
  font-size: 10px;
  font-weight: 800;
}
.log-row .chg-main small {
  white-space: normal;
}
.heatmap-hd {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
@media (max-width: 950px) {
  .heatmap-hd {
    width: 100%;
    justify-content: space-between;
    gap: 8px;
  }
}
</style>
