<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { SyncStateItem, SyncStatusResponse } from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import { useAsyncData } from '../../../composables/use-async-data';
import { useToast } from '../../../composables/use-toast';
import { useAppStore } from '../../../stores/app.store';
import { formatDateTime } from '../../../utils/time';
import { getSyncStatus, refreshSync } from '../api/sync.api';

const appStore = useAppStore();
const toast = useToast();

const state = useAsyncData<SyncStatusResponse>(() =>
  getSyncStatus(appStore.currentCarId as number),
);
const status = computed(() => state.data.value);
const refreshing = ref(false);

const TASK_LABELS: Record<string, string> = {
  mv_refresh: '物化快照刷新',
  battery_snapshot: '电池快照采集',
  alert_eval: '告警规则评估',
};

const metaText = computed(() => {
  const current = status.value;
  if (!current) return state.loading.value ? '加载中…' : '不可用';
  return `${current.materialized.dailyRows} 日快照 / ${current.materialized.hourlyRows} 小时快照 · 缓存 ${current.cache.driver === 'redis' ? 'Redis' : '本地 LRU'}`;
});

const rows = computed(() =>
  (status.value?.items ?? []).map((item) => ({
    ...item,
    label: TASK_LABELS[item.task] ?? item.task,
    ok: item.status === 'success',
    statusText:
      item.status === 'success' ? '成功' : item.status === 'failed' ? '失败' : item.status,
    meta: [
      item.message,
      item.durationMs !== null ? `${item.durationMs} ms` : '',
      item.lastSuccessAt ? `最近成功 ${formatDateTime(item.lastSuccessAt)}` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  })),
);

function stateIcon(item: SyncStateItem): string {
  return item.status === 'success' ? 'check' : 'alert';
}

async function refreshNow(): Promise<void> {
  const carId = appStore.currentCarId;
  if (!carId || refreshing.value) return;
  refreshing.value = true;
  try {
    const result = await refreshSync(carId);
    toast.show(
      `已刷新物化快照：日 ${result.dailyRows} 条 · 小时 ${result.hourlyRows} 条（${result.durationMs} ms）`,
    );
    await state.run();
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '刷新失败');
  } finally {
    refreshing.value = false;
  }
}

onMounted(() => {
  if (appStore.currentCarId) void state.run();
});
</script>

<template>
  <BaseCard class="c12" title="同步与物化快照" :meta="metaText">
    <template #header-right>
      <div class="sync-hd">
        <span class="card-meta">{{ metaText }}</span>
        <BaseButton
          size="small"
          icon="refresh"
          :disabled="refreshing || !appStore.currentCarId"
          @click="refreshNow"
        >
          {{ refreshing ? '刷新中…' : '立即刷新物化快照' }}
        </BaseButton>
      </div>
    </template>

    <div class="sync-cache-row">
      <span>
        缓存后端
        <b>{{ status?.cache.driver === 'redis' ? 'Redis' : '进程内 LRU' }}</b>
      </span>
      <BaseTag :tone="status?.cache.redisReady ? 'info' : 'plain'">
        {{
          status?.cache.redisConfigured
            ? status.cache.redisReady
              ? 'REDIS_URL 已配置 · 已连接'
              : 'REDIS_URL 已配置 · 未连接（降级 LRU）'
            : '未配置 REDIS_URL · 仅本地 LRU'
        }}
      </BaseTag>
      <span v-if="status?.materialized.refreshedAt" class="sync-refreshed">
        快照时间 {{ formatDateTime(status.materialized.refreshedAt) }}
      </span>
    </div>

    <template v-if="rows.length > 0">
      <div v-for="item in rows" :key="item.key" class="chg-row static sync-row">
        <span class="chg-icon" :class="item.ok ? '' : 'warn'">
          <AppIcon :name="stateIcon(item)" />
        </span>
        <span class="chg-main">
          <b>{{ item.label }}</b>
          <small>{{ item.meta }}</small>
        </span>
        <BaseTag :tone="item.ok ? 'info' : 'warn'">{{ item.statusText }}</BaseTag>
      </div>
    </template>
    <p v-else-if="state.error.value" class="mini-note">同步状态加载失败：{{ state.error.value }}</p>
    <p v-else class="mini-note">暂无同步任务记录（物化快照随服务启动或点击上方按钮刷新）。</p>

    <p class="mini-note">
      物化快照写入 app.mv_daily_stats / app.mv_hourly_stats（由只读连接聚合后落 app schema，避免触碰
      TeslaMate 公开表）；后台按 SYNC_REFRESH_INTERVAL_MINUTES 周期自动重建，概览近 7
      日里程优先读取快照、空时回退实时查询。行程详情使用 app.drive_tracks
      轨迹预计算快照（定位签名变化自动重算）。
    </p>
  </BaseCard>
</template>

<style scoped>
.sync-hd {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
.sync-cache-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 10px 12px;
  margin-bottom: 8px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--inset);
  font-size: 12px;
  color: var(--text-2);
}
.sync-cache-row b {
  color: var(--text);
  font-weight: 600;
}
.sync-refreshed {
  margin-left: auto;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.sync-row .chg-main small {
  white-space: normal;
  line-height: 1.5;
}
</style>
