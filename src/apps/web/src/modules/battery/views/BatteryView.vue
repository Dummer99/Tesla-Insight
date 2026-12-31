<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import type { BatteryOverviewResponse } from '@tesla-insight/shared';
import BaseAnchorNav from '../../../components/base/BaseAnchorNav.vue';
import BaseSheet from '../../../components/base/BaseSheet.vue';
import BaseSkeleton from '../../../components/base/BaseSkeleton.vue';
import BaseStateCard from '../../../components/base/BaseStateCard.vue';
import PageHeader from '../../../components/base/PageHeader.vue';
import type { SheetField } from '../../../components/base/base.types';
import { useAsyncData } from '../../../composables/use-async-data';
import { usePageHeader } from '../../../composables/use-page-header';
import { useToast } from '../../../composables/use-toast';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { distanceUnitLabel, toDisplayDistance } from '../../../utils/units';
import {
  captureBatterySnapshots,
  getBatteryOverview,
  updateBatteryProfile,
} from '../api/battery.api';
import CapacityCard from '../components/CapacityCard.vue';
import ChargingEnvironmentCard from '../components/ChargingEnvironmentCard.vue';
import ChargingHabitsCard from '../components/ChargingHabitsCard.vue';
import RangeAchievementCard from '../components/RangeAchievementCard.vue';
import SohCard from '../components/SohCard.vue';

const appStore = useAppStore();
const toast = useToast();

const state = useAsyncData<BatteryOverviewResponse>(() =>
  getBatteryOverview(appStore.currentCarId as number),
);
const overview = computed(() => state.data.value);

const capturing = ref(false);
const profileSheetOpen = ref(false);

const unit = computed(() => distanceUnitLabel(appStore.distanceUnit));
const fullRangeText = computed(() => {
  const rated = overview.value?.soh.latestRatedRangeKm ?? null;
  if (rated === null) return DASH;
  return `${formatNumber(toDisplayDistance(rated, appStore.distanceUnit), 1)} ${unit.value}`;
});
const capacityText = computed(() => {
  const latest = overview.value?.capacity.latestKwh ?? null;
  return latest !== null ? `${formatNumber(latest, 1)} kWh` : DASH;
});

const subtitle = computed(() => {
  if (!overview.value) return '加载中…';
  return `满充 ${fullRangeText.value} · 容量估算 ${capacityText.value}`;
});
const eyebrow = computed(() => {
  const soh = overview.value?.soh.value;
  if (soh === null || soh === undefined) return 'Battery · 待配置';
  return `Battery · SOH ${formatNumber(soh, 1)}%`;
});
usePageHeader(() => ({ title: '电池', subtitle: subtitle.value }));

const showSkeleton = computed(
  () => (!appStore.carsLoaded || state.loading.value) && !overview.value && !state.error.value,
);
const showError = computed(() => Boolean(state.error.value) && !overview.value);

async function captureNow(): Promise<void> {
  if (!appStore.currentCarId || capturing.value) return;
  capturing.value = true;
  try {
    const result = await captureBatterySnapshots(appStore.currentCarId);
    toast.show(`采集完成：新增 ${result.captured} 条，共 ${result.totalSnapshots} 条快照`);
    await state.run();
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '采集失败');
  } finally {
    capturing.value = false;
  }
}

const profileFields = computed<SheetField[]>(() => {
  const profile = overview.value?.profile;
  return [
    {
      id: 'nominalRatedRangeKm',
      label: `标称额定续航（${unit.value}，留空清除）`,
      value: profile?.nominalRatedRangeKm != null ? String(profile.nominalRatedRangeKm) : '',
      inputmode: 'decimal',
      placeholder: '例如 469',
    },
    {
      id: 'usableKwhNew',
      label: '新车可用容量（kWh，可选）',
      value: profile?.usableKwhNew != null ? String(profile.usableKwhNew) : '',
      inputmode: 'decimal',
      placeholder: '例如 58',
    },
    {
      id: 'note',
      label: '备注（可选）',
      value: profile?.note ?? '',
      inputmode: 'text',
      placeholder: '例如 2026 Model 3 RWD 50kWh',
    },
  ];
});
const profileDesc =
  '标称额定续航用于 SOH 计算；新车可用容量用于行程耗电精确口径（Metric energy.trip_kwh）。写入 app.car_profiles，不修改 TeslaMate 原表。';

async function submitProfile(values: Record<string, string>): Promise<void> {
  if (!appStore.currentCarId) return;
  const parseNullable = (raw: string | undefined): number | null | undefined => {
    const trimmed = (raw ?? '').trim();
    if (trimmed === '') return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : Number.NaN;
  };
  const nominalInput = parseNullable(values.nominalRatedRangeKm);
  const usableInput = parseNullable(values.usableKwhNew);
  if (Number.isNaN(nominalInput) || Number.isNaN(usableInput)) {
    toast.show('请输入合法的数值');
    return;
  }
  // 标称续航是里程口径，按展示单位输入后换算回 km 存储
  const nominalKm =
    nominalInput === null || nominalInput === undefined
      ? null
      : appStore.distanceUnit === 'mi'
        ? nominalInput * 1.609344
        : nominalInput;
  try {
    await updateBatteryProfile(appStore.currentCarId, {
      nominalRatedRangeKm: nominalKm === null ? null : Math.round(nominalKm * 100) / 100,
      usableKwhNew: usableInput === null || usableInput === undefined ? null : usableInput,
      note: values.note?.trim() ? values.note.trim() : null,
    });
    toast.show('已保存车辆标称参数');
    await Promise.all([state.run(), appStore.loadCars(true)]);
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '保存失败');
  }
}

function openProfileSheet(): void {
  profileSheetOpen.value = true;
}

onMounted(() => {
  void (async () => {
    await appStore.loadCars();
    if (!appStore.currentCarId) return;
    await state.run();
  })();
});

watch(
  () => [appStore.currentCarId, appStore.syncTick],
  () => {
    if (appStore.currentCarId) void state.run();
  },
);

const sectionNav = [
  { id: 'sec-soh', label: 'SOH 趋势' },
  { id: 'sec-capacity', label: '容量估算' },
  { id: 'sec-habits', label: '充电习惯' },
  { id: 'sec-range', label: '续航达成' },
  { id: 'sec-environment', label: '充电环境' },
];
</script>

<template>
  <section>
    <PageHeader :eyebrow="eyebrow" title="电池" :subtitle="subtitle" />

    <BaseSkeleton v-if="showSkeleton" />
    <BaseStateCard
      v-else-if="showError"
      variant="error"
      title="电池数据加载失败"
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

    <template v-else-if="overview">
      <BaseAnchorNav :items="sectionNav" />
      <div class="grid">
        <SohCard
          id="sec-soh"
          :overview="overview"
          :capturing="capturing"
          @capture="captureNow"
          @edit-profile="openProfileSheet"
        />
        <CapacityCard id="sec-capacity" :overview="overview" />
        <ChargingHabitsCard id="sec-habits" :overview="overview" />
        <RangeAchievementCard id="sec-range" :overview="overview" />
        <ChargingEnvironmentCard id="sec-environment" :overview="overview" />
      </div>
    </template>

    <BaseSheet
      v-model:open="profileSheetOpen"
      title="标称参数"
      :desc="profileDesc"
      :fields="profileFields"
      ok-text="保存"
      @confirm="submitProfile"
    />
  </section>
</template>
