<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { getCarStatus } from '../../../api/car.api';
import BaseSheet from '../../../components/base/BaseSheet.vue';
import BaseSkeleton from '../../../components/base/BaseSkeleton.vue';
import BaseStateCard from '../../../components/base/BaseStateCard.vue';
import BaseTile from '../../../components/base/BaseTile.vue';
import PageHeader from '../../../components/base/PageHeader.vue';
import { useAsyncData } from '../../../composables/use-async-data';
import { usePageHeader } from '../../../composables/use-page-header';
import { usePolling } from '../../../composables/use-polling';
import { useToast } from '../../../composables/use-toast';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatClock, nowLocal } from '../../../utils/time';
import {
  consumptionUnitLabel,
  distanceUnitLabel,
  speedUnitLabel,
  toDisplayConsumption,
  toDisplayDistance,
  toDisplaySpeed,
} from '../../../utils/units';
import { getOverview } from '../api/overview.api';
import AlertsStrip from '../components/AlertsStrip.vue';
import DailyDistanceCard from '../components/DailyDistanceCard.vue';
import RecentChargeCard from '../components/RecentChargeCard.vue';
import RecentDrivesCard from '../components/RecentDrivesCard.vue';
import StatusHeroCard from '../components/StatusHeroCard.vue';
import TodayTimelineCard from '../components/TodayTimelineCard.vue';
import VehicleSummaryCard from '../components/VehicleSummaryCard.vue';

const appStore = useAppStore();
const router = useRouter();
const toast = useToast();

const overviewState = useAsyncData(() => getOverview(appStore.currentCarId as number));
const statusState = useAsyncData(() => getCarStatus(appStore.currentCarId as number));
const climateOpen = ref(false);

const overview = computed(() => overviewState.data.value);
const status = computed(() => statusState.data.value);

const subtitle = computed(() => {
  const latest = status.value?.latestPosition;
  const car = appStore.currentCar;
  const baseName = car ? (car.name ?? (car.model ? `Model ${car.model}` : '我的 Tesla')) : 'Tesla';
  const name =
    car?.marketingName && !baseName.includes(car.marketingName)
      ? `${baseName} ${car.marketingName}`
      : baseName;
  return `${name} · ${latest ? `更新于 ${formatClock(latest.date)}` : '等待数据'}`;
});
const eyebrow = computed(() => `Overview · ${nowLocal().format('MM.DD')}`);
usePageHeader(() => ({ title: '总览', subtitle: subtitle.value }));

const showSkeleton = computed(
  () =>
    !appStore.carsLoaded ||
    ((overviewState.loading.value || statusState.loading.value) && !overview.value),
);
const errorText = computed(
  () => appStore.carsError ?? overviewState.error.value ?? statusState.error.value,
);
const showError = computed(
  () => !showSkeleton.value && Boolean(errorText.value) && !overview.value,
);
const hasCar = computed(() => Boolean(appStore.currentCar));

const tiles = computed(() => {
  const data = overview.value;
  if (!data) return null;
  const unit = appStore.distanceUnit;
  const distanceLabel = distanceUnitLabel(unit);
  const consumption = data.last14d.avgConsumptionWhKm;
  return {
    km14: {
      value: formatNumber(toDisplayDistance(data.last14d.km, unit), 1),
      unit: distanceLabel,
      sub: `${data.last14d.trips} 段行程 · ${data.last14d.hours} 小时`,
    },
    consumption: {
      value: consumption !== null ? formatNumber(toDisplayConsumption(consumption, unit), 0) : DASH,
      unit: consumptionUnitLabel(unit),
      sub:
        data.last14d.energyKwh !== null
          ? `${formatNumber(data.last14d.energyKwh, 2)} kWh ÷ ${formatNumber(toDisplayDistance(data.last14d.km, unit), 1)} ${distanceLabel}`
          : '净耗电数据不足',
    },
    ascent: {
      value: formatNumber(data.last14d.ascentM),
      unit: 'm',
      sub: `下降 ${formatNumber(data.last14d.descentM)} m`,
    },
    speed: {
      value:
        data.last14d.avgSpeedKmh !== null
          ? formatNumber(toDisplaySpeed(data.last14d.avgSpeedKmh, unit), 1)
          : DASH,
      unit: speedUnitLabel(unit),
      sub: '近 14 日平均',
    },
  };
});

async function reload(): Promise<void> {
  await appStore.loadCars(true);
  if (!appStore.currentCarId) return;
  await Promise.all([overviewState.run(), statusState.run()]);
}

function onRefresh(): void {
  appStore.triggerSync();
  toast.show('已刷新车辆状态');
}

function openDrive(driveId: number): void {
  void router.push(`/drives/${driveId}`);
}

function openCharge(): void {
  void router.push('/charging');
}

function openVehicle(): void {
  void router.push('/vehicle');
}

function goSettings(): void {
  climateOpen.value = false;
  void router.push('/settings');
}

onMounted(() => {
  void (async () => {
    await appStore.loadCars();
    if (!appStore.currentCarId) return;
    await Promise.all([overviewState.run(), statusState.run()]);
  })();
});

watch(
  () => appStore.syncTick,
  () => {
    if (appStore.currentCarId) void Promise.all([overviewState.run(), statusState.run()]);
  },
);

// 车况与今日概览 30s 轮询（仅前台；服务端缓存 TTL：状态 30s / 概览 60s）
usePolling(() => {
  if (appStore.currentCarId && !appStore.syncBusy) {
    void Promise.all([overviewState.run(), statusState.run()]);
  }
}, 30_000);
</script>

<template>
  <section>
    <PageHeader :eyebrow="eyebrow" title="总览" :subtitle="subtitle" />

    <BaseSkeleton v-if="showSkeleton" />
    <BaseStateCard
      v-else-if="showError"
      variant="error"
      title="数据读取失败"
      :description="errorText ?? '请检查 TeslaMate 服务与网络后重试。'"
      action-text="重试"
      @action="reload"
    />
    <BaseStateCard
      v-else-if="!hasCar"
      title="还没有车辆数据"
      description="请确认 TeslaMate 的 cars 表已有车辆记录并完成首次同步。"
      action-text="重新加载"
      @action="reload"
    />

    <div v-else-if="overview && tiles" class="grid">
      <AlertsStrip :alerts="overview.alerts" @handle="router.push('/settings')" />

      <StatusHeroCard
        :status="status"
        :overview="overview"
        @refresh="onRefresh"
        @climate="climateOpen = true"
        @location="openVehicle"
      />

      <RecentChargeCard :charge="overview.recentCharge" @open="openCharge" />

      <BaseTile
        class="c3"
        label="近 14 日里程"
        :value="tiles.km14.value"
        :unit="tiles.km14.unit"
        :sub="tiles.km14.sub"
      />
      <BaseTile
        class="c3"
        label="平均能耗"
        :value="tiles.consumption.value"
        :unit="tiles.consumption.unit"
        :sub="tiles.consumption.sub"
      />
      <BaseTile
        class="c3"
        label="累计爬升"
        :value="tiles.ascent.value"
        :unit="tiles.ascent.unit"
        :sub="tiles.ascent.sub"
      />
      <BaseTile
        class="c3"
        label="平均时速"
        :value="tiles.speed.value"
        :unit="tiles.speed.unit"
        :sub="tiles.speed.sub"
      />

      <DailyDistanceCard :daily="overview.daily" />
      <TodayTimelineCard :overview="overview" />
      <RecentDrivesCard
        :drives="overview.recentDrives"
        @open="openDrive"
        @all="router.push('/drives')"
      />
      <VehicleSummaryCard :car="appStore.currentCar" :status="status" @open="openVehicle" />
    </div>

    <BaseSheet
      v-model:open="climateOpen"
      title="开启空调"
      desc="TeslaMate 为只读数据源，无法下发车辆指令。开启空调等远程控制需要授权 Tesla Fleet API（阶段三开放，当前保持只读）。"
      ok-text="去设置"
      cancel-text="知道了"
      @confirm="goSettings"
    />
  </section>
</template>
