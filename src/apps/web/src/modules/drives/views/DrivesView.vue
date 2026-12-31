<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type {
  DriveCompareResponse,
  DriveDetail as DriveDetailDto,
  DriveListResponse,
  DriveListItem,
  DriveTagListResponse,
} from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseChip from '../../../components/base/BaseChip.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseSeg from '../../../components/base/BaseSeg.vue';
import BaseSkeleton from '../../../components/base/BaseSkeleton.vue';
import BaseStateCard from '../../../components/base/BaseStateCard.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import PageHeader from '../../../components/base/PageHeader.vue';
import { useAsyncData } from '../../../composables/use-async-data';
import { useMediaQuery } from '../../../composables/use-media-query';
import { usePageHeader } from '../../../composables/use-page-header';
import { useToast } from '../../../composables/use-toast';
import { useAppStore } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import {
  formatClock,
  formatDayLabel,
  lastDaysRangeIso,
  localDateKey,
  todayRangeIso,
} from '../../../utils/time';
import {
  consumptionUnitLabel,
  distanceUnitLabel,
  toDisplayConsumption,
  toDisplayDistance,
} from '../../../utils/units';
import { compareDrives, getDriveDetail, getDriveTags, listDrives } from '../api/drive.api';
import DriveCompareCard from '../components/DriveCompareCard.vue';
import DriveDetail from '../components/DriveDetail.vue';

type FilterKey = 'all' | 'today' | 'short';
type SortKey = 'recent' | 'distance' | 'duration' | 'speed';

const PAGE_SIZE = 50;
const MAX_COMPARE = 5;
const SORT_PARAM: Record<SortKey, string> = {
  recent: 'startDate:desc',
  distance: 'distance:desc',
  duration: 'durationMin:desc',
  speed: 'speedMax:desc',
};
const sortOptions = [
  { value: 'recent', label: '最新' },
  { value: 'distance', label: '里程' },
  { value: 'duration', label: '时长' },
  { value: 'speed', label: '最高速' },
];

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

const filter = ref<FilterKey>('all');
const rangeKey = ref<RangeKey>('14d');
const searchText = ref('');
const searchQuery = ref('');
const activeTag = ref<string | null>(null);
const sortKey = ref<SortKey>('recent');
const loadedPage = ref(0);
const moreItems = ref<DriveListItem[]>([]);
const loadingMore = ref(false);

const selectedId = computed<number | null>(() => {
  const raw = route.params.id;
  if (typeof raw !== 'string') return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
});

function listRange(): { from: string; to: string } {
  if (filter.value === 'today') return todayRangeIso();
  if (rangeKey.value === 'all') {
    return {
      from: appStore.currentCar?.dataStartDate ?? lastDaysRangeIso(365).from,
      to: new Date().toISOString(),
    };
  }
  const days = rangeKey.value === '30d' ? 30 : rangeKey.value === '90d' ? 90 : 14;
  return lastDaysRangeIso(days);
}

const listState = useAsyncData<DriveListResponse>(() => {
  const carId = appStore.currentCarId as number;
  const range = listRange();
  return listDrives({
    carId,
    from: range.from,
    to: range.to,
    page: 1,
    pageSize: PAGE_SIZE,
    sort: SORT_PARAM[sortKey.value],
    ...(filter.value === 'short' ? { maxDistanceKm: 5 } : {}),
    ...(activeTag.value !== null ? { tag: activeTag.value } : {}),
    ...(searchQuery.value ? { q: searchQuery.value } : {}),
  });
});

const tagsState = useAsyncData<DriveTagListResponse>(() =>
  getDriveTags(appStore.currentCarId as number),
);

const detailState = useAsyncData<DriveDetailDto>(() => {
  return getDriveDetail(selectedId.value as number, appStore.currentCarId as number);
});

const compareState = useAsyncData<DriveCompareResponse>(() => {
  return compareDrives(appStore.currentCarId as number, selectedCompareIds.value);
});

const list = computed(() => listState.data.value);
const detail = computed(() => detailState.data.value);
const tags = computed(() => tagsState.data.value?.items ?? []);
const items = computed<DriveListItem[]>(() => {
  const firstPage = list.value?.items ?? [];
  const seen = new Set(firstPage.map((drive) => drive.id));
  return [...firstPage, ...moreItems.value.filter((drive) => !seen.has(drive.id))];
});
const total = computed(() => list.value?.page.total ?? 0);
const hasMore = computed(() => items.value.length < total.value);

const unit = computed(() => appStore.distanceUnit);
const distanceLabel = computed(() => distanceUnitLabel(unit.value));

const detailReady = computed(() => detail.value !== null && detail.value.id === selectedId.value);

// 计数（仅当单页已覆盖全部记录且未按标签筛选时展示，避免分页/筛选误导）
const counts = computed(() => {
  const data = list.value;
  if (!data || data.page.total !== items.value.length || activeTag.value !== null) return null;
  const todayFrom = todayRangeIso().from;
  return {
    all: items.value.length,
    today: items.value.filter((drive) => drive.startDate >= todayFrom).length,
    short: items.value.filter((drive) => drive.distanceKm !== null && drive.distanceKm < 5).length,
  };
});

interface DriveGroup {
  key: string;
  label: string;
  km: number;
  items: DriveListItem[];
}

const groups = computed<DriveGroup[]>(() => {
  const map = new Map<string, DriveGroup>();
  for (const drive of items.value) {
    const key = localDateKey(drive.startDate);
    const existing = map.get(key);
    if (existing) {
      existing.items.push(drive);
      existing.km += drive.distanceKm ?? 0;
    } else {
      map.set(key, {
        key,
        label: formatDayLabel(drive.startDate),
        km: drive.distanceKm ?? 0,
        items: [drive],
      });
    }
  }
  return [...map.values()];
});

const rangeLabel = computed(() => {
  if (filter.value === 'today') return '今日';
  const base =
    rangeKey.value === 'all'
      ? '历史全部'
      : rangeKey.value === '30d'
        ? '近 30 天'
        : rangeKey.value === '90d'
          ? '近 90 天'
          : '近 14 天';
  return filter.value === 'short' ? `${base} · 短途 < 5 km` : base;
});

const subtitle = computed(() => {
  const data = list.value;
  if (!data) return '加载中…';
  const km = formatNumber(toDisplayDistance(data.summary.totalKm, unit.value), 1);
  const tagText = activeTag.value !== null ? ` · 标签 #${activeTag.value}` : '';
  return `${data.summary.count} 段 · ${km} ${distanceLabel.value} · ${rangeLabel.value}${tagText}`;
});
const eyebrow = computed(() => `Drives · ${list.value?.summary.count ?? '—'} 段`);
usePageHeader(() => ({ title: '行程', subtitle: subtitle.value }));

const showSkeleton = computed(
  () => (!appStore.carsLoaded || listState.loading.value) && !list.value && !listState.error.value,
);
const showError = computed(() => Boolean(listState.error.value) && !list.value);

function distanceText(km: number | null): string {
  if (km === null) return DASH;
  return formatNumber(toDisplayDistance(km, unit.value), 1);
}
function consumptionText(value: number | null): string {
  if (value === null) return DASH;
  return formatNumber(toDisplayConsumption(value, unit.value), 0);
}

// ---------- 列表加载 / 分页 ----------
function resetPaging(): void {
  loadedPage.value = 0;
  moreItems.value = [];
}

async function loadList(): Promise<void> {
  if (!appStore.currentCarId) return;
  await listState.run();
  if (!listState.error.value) loadedPage.value = 1;
  const data = listState.data.value;
  if (!isMobile.value && !selectedId.value && !compareReady.value && data && data.items[0]) {
    void router.replace(`/drives/${data.items[0].id}`);
  }
}

async function reloadList(): Promise<void> {
  resetPaging();
  await loadList();
}

async function loadMore(): Promise<void> {
  if (!appStore.currentCarId || loadingMore.value || !hasMore.value) return;
  loadingMore.value = true;
  try {
    const nextPage = loadedPage.value + 1;
    const range = listRange();
    const result = await listDrives({
      carId: appStore.currentCarId,
      from: range.from,
      to: range.to,
      page: nextPage,
      pageSize: PAGE_SIZE,
      sort: SORT_PARAM[sortKey.value],
      ...(filter.value === 'short' ? { maxDistanceKm: 5 } : {}),
      ...(activeTag.value !== null ? { tag: activeTag.value } : {}),
      ...(searchQuery.value ? { q: searchQuery.value } : {}),
    });
    const seen = new Set(items.value.map((drive) => drive.id));
    moreItems.value = [...moreItems.value, ...result.items.filter((drive) => !seen.has(drive.id))];
    loadedPage.value = nextPage;
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '加载更多失败');
  } finally {
    loadingMore.value = false;
  }
}

function selectDrive(driveId: number): void {
  if (selectedId.value !== driveId) void router.push(`/drives/${driveId}`);
}

function closeDetail(): void {
  void router.push('/drives');
}

function setFilter(next: FilterKey): void {
  if (filter.value === next) return;
  filter.value = next;
  if (isMobile.value && selectedId.value) void router.push('/drives');
  void reloadList();
}

function toggleTag(tag: string | null): void {
  if (activeTag.value === tag) return;
  activeTag.value = tag;
  if (isMobile.value && selectedId.value) void router.push('/drives');
  void reloadList();
}

function setRange(next: RangeKey): void {
  if (rangeKey.value === next) return;
  rangeKey.value = next;
  if (isMobile.value && selectedId.value) void router.push('/drives');
  void reloadList();
}

let searchTimer: ReturnType<typeof setTimeout> | null = null;
watch(searchText, (value) => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const next = value.trim();
    if (next === searchQuery.value) return;
    searchQuery.value = next;
    void reloadList();
  }, 320);
});
onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

const sortModel = computed<string>({
  get: () => sortKey.value,
  set: (value) => {
    const next = value as SortKey;
    if (next === sortKey.value) return;
    sortKey.value = next;
    void reloadList();
  },
});

// ---------- 多行程对比 ----------
const compareMode = ref(false);
const compareReady = ref(false);
const selectedCompareIds = ref<number[]>([]);

function toggleCompareMode(): void {
  if (compareMode.value) {
    exitCompare();
    return;
  }
  compareMode.value = true;
  compareReady.value = false;
  selectedCompareIds.value = [];
  if (isMobile.value && selectedId.value) void router.push('/drives');
}

function toggleCompareSelection(driveId: number): void {
  const index = selectedCompareIds.value.indexOf(driveId);
  if (index >= 0) {
    selectedCompareIds.value = selectedCompareIds.value.filter((id) => id !== driveId);
  } else {
    if (selectedCompareIds.value.length >= MAX_COMPARE) {
      toast.show(`最多同时对比 ${MAX_COMPARE} 段行程`);
      return;
    }
    selectedCompareIds.value = [...selectedCompareIds.value, driveId];
  }
  compareReady.value = false;
}

async function startCompare(): Promise<void> {
  if (selectedCompareIds.value.length < 2) {
    toast.show('请至少选择 2 段行程');
    return;
  }
  compareReady.value = true;
  await compareState.run();
  if (compareState.error.value) {
    compareReady.value = false;
    toast.show(compareState.error.value);
    return;
  }
  if ((compareState.data.value?.items.length ?? 0) === 0) {
    compareReady.value = false;
    toast.show('未找到所选行程，请刷新后重试');
  }
}

function exitCompare(): void {
  compareMode.value = false;
  compareReady.value = false;
  selectedCompareIds.value = [];
}

function onTripClick(driveId: number): void {
  if (compareMode.value) {
    toggleCompareSelection(driveId);
    return;
  }
  selectDrive(driveId);
}

async function refreshAfterAnnotation(): Promise<void> {
  await Promise.all([reloadList(), tagsState.run()]);
  if (selectedId.value && appStore.currentCarId) void detailState.run();
}

watch(
  selectedId,
  (id) => {
    if (id && appStore.currentCarId) {
      void detailState.run();
    }
  },
  { immediate: true },
);

watch(
  () => [appStore.currentCarId, appStore.syncTick],
  () => {
    if (!appStore.currentCarId) return;
    void reloadList();
    void tagsState.run();
    if (selectedId.value) void detailState.run();
    if (compareReady.value) void compareState.run();
  },
);

onMounted(() => {
  void (async () => {
    await appStore.loadCars();
    if (!appStore.currentCarId) return;
    await Promise.all([loadList(), tagsState.run()]);
    if (selectedId.value) void detailState.run();
  })();
});
</script>

<template>
  <section>
    <PageHeader :eyebrow="eyebrow" title="行程" :subtitle="subtitle" />

    <div class="seg-inline list-controls" role="group" aria-label="行程范围与搜索">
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
          placeholder="搜索起终点 / 地址 / 行程 ID"
          aria-label="搜索行程"
        />
      </label>
    </div>

    <div class="seg-inline" role="group" aria-label="行程筛选">
      <BaseChip :active="filter === 'all'" @click="setFilter('all')">
        全部 <em v-if="counts">{{ counts.all }}</em>
      </BaseChip>
      <BaseChip :active="filter === 'today'" @click="setFilter('today')">
        今日 <em v-if="counts">{{ counts.today }}</em>
      </BaseChip>
      <BaseChip :active="filter === 'short'" @click="setFilter('short')">
        短途 &lt; 5 km <em v-if="counts">{{ counts.short }}</em>
      </BaseChip>
    </div>

    <div class="seg-inline drives-toolbar">
      <div class="tag-chips" role="group" aria-label="标签筛选">
        <template v-if="tags.length > 0">
          <BaseChip :active="activeTag === null" @click="toggleTag(null)">全部标签</BaseChip>
          <BaseChip
            v-for="item in tags"
            :key="item.tag"
            :active="activeTag === item.tag"
            @click="toggleTag(item.tag)"
          >
            {{ item.tag }} <em>{{ item.count }}</em>
          </BaseChip>
        </template>
        <BaseChip v-else is-static>暂无标签</BaseChip>
      </div>
      <div class="drives-tools">
        <BaseSeg v-model="sortModel" :options="sortOptions" />
        <BaseButton
          v-if="!compareMode"
          size="small"
          variant="ghost"
          icon="layers"
          @click="toggleCompareMode"
        >
          对比行程
        </BaseButton>
        <template v-else>
          <BaseButton
            size="small"
            variant="primary"
            :disabled="selectedCompareIds.length < 2 || compareState.loading.value"
            @click="startCompare"
          >
            对比已选（{{ selectedCompareIds.length }}/{{ MAX_COMPARE }}）
          </BaseButton>
          <BaseButton size="small" variant="ghost" icon="x" @click="exitCompare">退出</BaseButton>
        </template>
      </div>
    </div>

    <BaseSkeleton v-if="showSkeleton" />
    <BaseStateCard
      v-else-if="showError"
      variant="error"
      title="行程加载失败"
      :description="listState.error.value ?? '请稍后重试。'"
      action-text="重试"
      @action="reloadList"
    />
    <BaseStateCard
      v-else-if="!appStore.carsLoaded || !appStore.currentCarId"
      variant="error"
      title="尚未连接车辆"
      description="请确认 TeslaMate 数据源可用后重试。"
      action-text="重试"
      @action="reloadList"
    />

    <div v-else class="grid">
      <div class="card c5">
        <p v-if="compareMode" class="compare-hint">
          对比模式：点击行程选择 2–{{ MAX_COMPARE }} 段，再点「对比已选」并排比较。
        </p>
        <template v-if="items.length > 0">
          <template v-for="group in groups" :key="group.key">
            <div class="day-hd">
              <b>{{ group.label }}</b>
              <em>{{ formatNumber(toDisplayDistance(group.km, unit), 1) }} {{ distanceLabel }}</em>
            </div>
            <button
              v-for="drive in group.items"
              :key="drive.id"
              type="button"
              class="trip"
              :class="{
                on: compareMode ? selectedCompareIds.includes(drive.id) : drive.id === selectedId,
              }"
              :aria-pressed="
                compareMode ? selectedCompareIds.includes(drive.id) : drive.id === selectedId
              "
              @click="onTripClick(drive.id)"
            >
              <span
                v-if="compareMode"
                class="trip-check"
                :class="{ on: selectedCompareIds.includes(drive.id) }"
              >
                <AppIcon v-if="selectedCompareIds.includes(drive.id)" name="check" />
              </span>
              <span class="t">{{ formatClock(drive.startDate) }}</span>
              <span class="route">
                <b>
                  {{ drive.startAddress ?? '未知起点' }}
                  <AppIcon name="arrow-r" />
                  {{ drive.endAddress ?? '未知终点' }}
                </b>
                <small>
                  {{ drive.durationMin ?? DASH }} 分钟 ·
                  {{ drive.energyKwh !== null ? `${formatNumber(drive.energyKwh, 2)} kWh` : DASH }}
                </small>
                <span v-if="drive.tags.length > 0 || drive.note" class="trip-tags">
                  <BaseTag v-for="tag in drive.tags" :key="tag" tone="info">{{ tag }}</BaseTag>
                  <em v-if="drive.note" class="trip-note">{{ drive.note }}</em>
                </span>
              </span>
              <span class="kpi">
                <b
                  >{{ distanceText(drive.distanceKm) }}<span>{{ distanceLabel }}</span></b
                >
                <small
                  >{{ consumptionText(drive.consumptionWhKm) }}
                  {{ consumptionUnitLabel(unit) }}</small
                >
              </span>
            </button>
          </template>
          <p class="mini-note">
            已加载 {{ items.length }} / {{ total }} 段 · 共 {{ list?.summary.count ?? 0 }} 段 ·
            {{ formatNumber(toDisplayDistance(list?.summary.totalKm ?? 0, unit), 1) }}
            {{ distanceLabel }}。
          </p>
          <div v-if="hasMore" class="load-more">
            <BaseButton size="small" :disabled="loadingMore" @click="loadMore">
              {{ loadingMore ? '加载中…' : `加载更多（剩余 ${total - items.length} 段）` }}
            </BaseButton>
          </div>
        </template>
        <BaseEmptyBox
          v-else-if="filter !== 'all' || activeTag !== null"
          title="该筛选条件下暂无行程"
        >
          当前筛选没有匹配的行程，试试切回“全部”或取消标签筛选。
        </BaseEmptyBox>
        <BaseEmptyBox v-else title="近 14 天还没有行程">
          连接 TeslaMate 并完成首次同步后，这里会显示行程记录。
        </BaseEmptyBox>
      </div>

      <DriveCompareCard
        v-if="compareReady"
        :items="compareState.data.value?.items ?? []"
        :loading="compareState.loading.value"
        @close="exitCompare"
      />
      <DriveDetail
        v-else-if="!isMobile || selectedId"
        :detail="detailReady ? detail : null"
        :loading="detailState.loading.value"
        :open="isMobile && Boolean(selectedId)"
        @close="closeDetail"
        @refresh="refreshAfterAnnotation"
        @open-drive="selectDrive"
      />
      <BaseCard v-if="isMobile && !selectedId && !compareReady" class="c12">
        <BaseEmptyBox title="选择一段行程">
          点击上方任意行程，查看轨迹回放、海拔剖面与速度 / 功率 / 电量曲线。
        </BaseEmptyBox>
      </BaseCard>
    </div>
  </section>
</template>

<style scoped>
.drives-toolbar {
  justify-content: space-between;
  align-items: center;
  gap: 8px 12px;
}
.tag-chips {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.drives-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-left: auto;
}
.compare-hint {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--amber);
  line-height: 1.5;
}
.trip-check {
  flex: 0 0 auto;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid var(--line);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--bg);
}
.trip-check.on {
  background: var(--accent);
  border-color: var(--accent);
}
.trip-check .ic {
  width: 12px;
  height: 12px;
}
.trip-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 5px;
}
.trip-note {
  font-style: normal;
  font-size: 11px;
  color: var(--text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}
.load-more {
  display: flex;
  justify-content: center;
  margin-top: 12px;
}
</style>
