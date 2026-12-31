<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import type {
  ChannelKind,
  ChannelStatusResponse,
  ChannelTestResponse,
} from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import { useAsyncData } from '../../../composables/use-async-data';
import { useToast } from '../../../composables/use-toast';
import { useAppStore } from '../../../stores/app.store';
import { getChannelStatus, testChannel } from '../api/channel.api';

const appStore = useAppStore();
const toast = useToast();

const state = useAsyncData<ChannelStatusResponse>(() => getChannelStatus());
const status = computed(() => state.data.value);
const results = reactive<Partial<Record<ChannelKind, ChannelTestResponse>>>({});
const testingKind = ref<ChannelKind | null>(null);

interface ChannelRow {
  kind: ChannelKind;
  icon: string;
  label: string;
  configured: boolean;
  meta: string;
  testText: string;
  canTest: boolean;
}

const rows = computed<ChannelRow[]>(() => {
  const current = status.value;
  if (!current) return [];
  const api = current.teslamateApi;
  const webhookRows = current.webhooks.map((webhook): ChannelRow => ({
    kind: webhook.kind,
    icon: webhook.kind === 'feishu' ? 'share' : 'info',
    label: webhook.kind === 'feishu' ? '飞书 Webhook' : '企业微信 Webhook',
    configured: webhook.configured,
    meta: webhook.configured
      ? `主机 ${webhook.host ?? '—'} · 告警评估命中后推送`
      : `未配置 ${webhook.kind === 'feishu' ? 'FEISHU_WEBHOOK_URL' : 'WECOM_WEBHOOK_URL'}`,
    testText: '发送测试',
    canTest: webhook.configured,
  }));
  return [
    {
      kind: 'teslamate_api',
      icon: 'shield',
      label: 'TeslaMate HTTP API',
      configured: api.configured,
      meta: api.configured
        ? `主机 ${api.host ?? '—'} · 令牌${api.tokenConfigured ? '已配置' : '未配置'} · 远程命令${api.featureRemoteCommand ? '开启' : '关闭'}`
        : '未配置 TESLAMATE_API_URL / TESLAMATE_API_TOKEN（实时状态降级为最后已知位置）',
      testText: '测试连接',
      canTest: api.configured,
    },
    ...webhookRows,
  ];
});

const metaText = computed(() => {
  const current = status.value;
  if (!current) return state.loading.value ? '加载中…' : '不可用';
  const configuredCount = rows.value.filter((row) => row.configured).length;
  return `${configuredCount} / ${rows.value.length} 个通道已配置 · 告警任务每 ${current.alertJob.intervalMinutes} 分钟`;
});

async function runTest(row: ChannelRow): Promise<void> {
  if (testingKind.value !== null) return;
  if (!row.configured) {
    toast.show(`${row.label} 尚未配置`);
    return;
  }
  if (row.kind === 'teslamate_api' && !appStore.currentCarId) {
    toast.show('尚未选择车辆，无法测试 TeslaMate API');
    return;
  }
  testingKind.value = row.kind;
  try {
    const result = await testChannel({
      kind: row.kind,
      ...(row.kind === 'teslamate_api' ? { carId: appStore.currentCarId as number } : {}),
    });
    results[row.kind] = result;
    toast.show(`${row.label}：${result.message}（${result.latencyMs} ms）`);
  } catch (error) {
    toast.show(error instanceof Error ? error.message : `${row.label} 测试失败`);
  } finally {
    testingKind.value = null;
  }
}

onMounted(() => {
  void state.run();
});
</script>

<template>
  <BaseCard class="c12" title="通道联调" :meta="metaText">
    <template v-if="rows.length > 0">
      <div v-for="row in rows" :key="row.kind" class="chg-row static channel-row">
        <span class="chg-icon" :class="row.configured ? '' : 'warn'">
          <AppIcon :name="row.icon" />
        </span>
        <span class="chg-main">
          <b>{{ row.label }}</b>
          <small>{{ row.meta }}</small>
          <small
            v-if="results[row.kind]"
            class="channel-result"
            :class="{ ok: results[row.kind]?.ok }"
          >
            {{ results[row.kind]?.ok ? '✓' : '✗' }} {{ results[row.kind]?.message }} ·
            {{ results[row.kind]?.latencyMs }} ms
          </small>
        </span>
        <BaseTag :tone="row.configured ? 'info' : 'warn'">
          {{ row.configured ? '已配置' : '未配置' }}
        </BaseTag>
        <BaseButton
          size="small"
          variant="ghost"
          icon="refresh"
          :disabled="!row.canTest || testingKind !== null"
          @click="runTest(row)"
        >
          {{ testingKind === row.kind ? '测试中…' : row.testText }}
        </BaseButton>
      </div>
      <p class="mini-note">
        状态仅展示主机名与是否配置，不返回 Webhook 路径或 Token
        明文；测试会真实请求上游（读取车辆状态）或向已配置 Webhook
        发送一条测试消息（可能产生外部请求）。告警推送按各规则启用的通道筛选（飞书 / 企业微信）。
      </p>
    </template>
    <BaseEmptyBox v-else-if="state.error.value" title="通道状态加载失败">
      {{ state.error.value }}
    </BaseEmptyBox>
    <p v-else class="mini-note">正在读取通道配置…</p>
  </BaseCard>
</template>

<style scoped>
.channel-row .chg-main small {
  white-space: normal;
  line-height: 1.5;
}
.channel-result {
  display: block;
  color: var(--amber);
  font-variant-numeric: tabular-nums;
}
.channel-result.ok {
  color: var(--green);
}
@media (max-width: 950px) {
  .channel-row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: start;
    gap: 8px 10px;
    padding: 14px 8px;
  }
  .channel-row .chg-icon {
    grid-column: 1;
    grid-row: 1;
  }
  .channel-row .chg-main {
    grid-column: 2;
    grid-row: 1;
  }
  .channel-row .chg-main b {
    white-space: normal;
    line-height: 1.4;
  }
  .channel-row .tag {
    grid-column: 3;
    grid-row: 1;
    justify-self: end;
  }
  .channel-row .btn {
    grid-column: 2 / 4;
    grid-row: 2;
    justify-self: start;
  }
}
</style>
