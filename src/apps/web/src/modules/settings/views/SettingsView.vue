<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import type { ConnectionStatusResponse, DataQualityResponse } from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseAnchorNav from '../../../components/base/BaseAnchorNav.vue';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseRows from '../../../components/base/BaseRows.vue';
import BaseSeg from '../../../components/base/BaseSeg.vue';
import BaseSkeleton from '../../../components/base/BaseSkeleton.vue';
import BaseStateCard from '../../../components/base/BaseStateCard.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import PageHeader from '../../../components/base/PageHeader.vue';
import { useAsyncData } from '../../../composables/use-async-data';
import { usePageHeader } from '../../../composables/use-page-header';
import { useToast } from '../../../composables/use-toast';
import { useAppStore, type ThemeMode } from '../../../stores/app.store';
import { DASH, formatNumber } from '../../../utils/format';
import { formatDateTime } from '../../../utils/time';
import { consumptionUnitLabel, distanceUnitLabel } from '../../../utils/units';
import type {
  AlertRuleCode,
  AlertRuleItem,
  AlertsResponse,
  AlertRulesResponse,
  MaintenanceListResponse,
} from '@tesla-insight/shared';
import BaseSheet from '../../../components/base/BaseSheet.vue';
import type { SheetField } from '../../../components/base/base.types';
import {
  acknowledgeAlert,
  evaluateAlerts,
  getAlertRules,
  getAlerts,
  updateAlertRule,
} from '../api/alert.api';
import { getMaintenanceRecords } from '../api/maintenance.api';
import { getConnectionStatus, getDataQuality } from '../api/setting.api';
import AlertRecordsCard from '../components/AlertRecordsCard.vue';
import AlertRulesCard from '../components/AlertRulesCard.vue';
import ChannelStatusCard from '../components/ChannelStatusCard.vue';
import ChargingPricingCard from '../components/ChargingPricingCard.vue';
import SyncStatusCard from '../components/SyncStatusCard.vue';
import MaintenanceCard from '../components/MaintenanceCard.vue';

const appStore = useAppStore();
const toast = useToast();

const state = useAsyncData<DataQualityResponse>(() =>
  getDataQuality(appStore.currentCarId as number),
);
const data = computed(() => state.data.value);

// ---- 数据源：PostgreSQL（应用库 / TeslaMate 只读库）与 Redis 实时连接状态 ----
const connState = useAsyncData<ConnectionStatusResponse>(() => getConnectionStatus());
const conn = computed(() => connState.data.value);

interface ConnectionRowView {
  key: string;
  label: string;
  host: string;
  detail: string;
  statusText: string;
  tone: 'default' | 'warn' | 'info' | 'live' | 'plain';
  state: 'ok' | 'warn' | 'off';
}

const loadingDetail = computed(() => (connState.loading.value && !conn.value ? '检测中…' : '—'));

const connectionRows = computed<ConnectionRowView[]>(() => {
  const current = conn.value;
  const buildPg = (
    key: string,
    label: string,
    info: ConnectionStatusResponse['appDb'] | undefined,
  ): ConnectionRowView => {
    if (!info) {
      return {
        key,
        label,
        host: '—',
        detail: loadingDetail.value,
        statusText: '检测中',
        tone: 'plain',
        state: 'off',
      };
    }
    const detail = !info.configured
      ? '未配置连接串'
      : info.connected
        ? `延迟 ${info.latencyMs ?? 0} ms${info.version ? ` · v${info.version}` : ''}`
        : (info.error ?? '连接失败');
    return {
      key,
      label,
      host: info.host ?? '—',
      detail,
      statusText: !info.configured ? '未配置' : info.connected ? '已连接' : '未连接',
      tone: !info.configured ? 'plain' : info.connected ? 'live' : 'warn',
      state: !info.configured ? 'off' : info.connected ? 'ok' : 'warn',
    };
  };
  const redisInfo = current?.redis;
  let redisRow: ConnectionRowView;
  if (!redisInfo) {
    redisRow = {
      key: 'redis',
      label: 'Redis 缓存',
      host: '—',
      detail: loadingDetail.value,
      statusText: '检测中',
      tone: 'plain',
      state: 'off',
    };
  } else if (!redisInfo.configured) {
    redisRow = {
      key: 'redis',
      label: 'Redis 缓存',
      host: '—',
      detail: '未配置 REDIS_URL · 使用进程内 LRU',
      statusText: '未配置',
      tone: 'plain',
      state: 'off',
    };
  } else if (redisInfo.connected) {
    redisRow = {
      key: 'redis',
      label: 'Redis 缓存',
      host: redisInfo.host ?? '—',
      detail: `延迟 ${redisInfo.latencyMs ?? 0} ms · 后端 redis`,
      statusText: '已连接',
      tone: 'live',
      state: 'ok',
    };
  } else {
    redisRow = {
      key: 'redis',
      label: 'Redis 缓存',
      host: redisInfo.host ?? '—',
      detail: redisInfo.error ?? '未连接 · 已降级为进程内 LRU',
      statusText: '未连接',
      tone: 'warn',
      state: 'warn',
    };
  }
  return [
    buildPg('appDb', 'PostgreSQL · 应用库', current?.appDb),
    buildPg('teslamateDb', 'PostgreSQL · TeslaMate 只读', current?.teslamateDb),
    redisRow,
  ];
});

// ---- 告警与保养（阶段三后端能力，本地配置视图） ----
interface OpsBundle {
  alerts: AlertsResponse;
  rules: AlertRulesResponse;
  maintenance: MaintenanceListResponse;
}

const opsState = useAsyncData<OpsBundle>(async () => {
  const carId = appStore.currentCarId as number;
  const [alerts, rules, maintenance] = await Promise.all([
    getAlerts(carId, 20),
    getAlertRules(carId),
    getMaintenanceRecords(carId),
  ]);
  return { alerts, rules, maintenance };
});
const ops = computed(() => opsState.data.value);
const evaluating = ref(false);
const ruleEdit = ref<AlertRuleItem | null>(null);

const THRESHOLD_LABELS: Record<string, string> = {
  socPct: '电量阈值（%）',
  hours: '未闭环时长（小时）',
  days: '停放天数（天）',
  dropPct: 'SOH 下降阈值（百分点）',
  leadDays: '提前提醒天数（天）',
  leadKm: '提前提醒里程（km）',
};

const ruleSheetOpen = computed<boolean>({
  get: () => ruleEdit.value !== null,
  set: (open) => {
    if (!open) ruleEdit.value = null;
  },
});

const ruleFields = computed<SheetField[]>(() => {
  const rule = ruleEdit.value;
  if (!rule) return [];
  return Object.entries(rule.threshold).map(([key, value]) => ({
    id: key,
    label: THRESHOLD_LABELS[key] ?? key,
    value: String(value),
    inputmode: 'decimal',
  }));
});

async function reloadOps(): Promise<void> {
  if (appStore.currentCarId) await opsState.run();
}

async function onToggleRule(code: AlertRuleCode, enabled: boolean): Promise<void> {
  try {
    await updateAlertRule(code, { enabled });
    toast.show(`已${enabled ? '开启' : '关闭'}规则：${code}`);
    await reloadOps();
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '规则更新失败');
  }
}

function onEditRule(rule: AlertRuleItem): void {
  ruleEdit.value = rule;
}

async function submitRuleThreshold(values: Record<string, string>): Promise<void> {
  const rule = ruleEdit.value;
  if (!rule) return;
  const threshold: Record<string, number> = {};
  for (const [key, raw] of Object.entries(values)) {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      toast.show('阈值必须为非负数字');
      return;
    }
    threshold[key] = parsed;
  }
  try {
    await updateAlertRule(rule.code, { threshold });
    toast.show('阈值已保存');
    ruleEdit.value = null;
    await reloadOps();
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '阈值保存失败');
  }
}

async function onAckAlert(id: number): Promise<void> {
  if (!appStore.currentCarId) return;
  try {
    await acknowledgeAlert(appStore.currentCarId, id);
    toast.show('已确认告警');
    await reloadOps();
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '确认失败');
  }
}

async function onEvaluateAlerts(): Promise<void> {
  if (!appStore.currentCarId || evaluating.value) return;
  evaluating.value = true;
  try {
    const result = await evaluateAlerts(appStore.currentCarId);
    toast.show(
      result.created > 0
        ? `评估完成：新增 ${result.created} 条告警`
        : `评估完成：无新增（触发 ${result.triggered} 项，已去重）`,
    );
    await reloadOps();
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '评估失败');
  } finally {
    evaluating.value = false;
  }
}

const subtitle = computed(() => '数据源 · 电价 · 数据质量');
usePageHeader(() => ({ title: '设置', subtitle: subtitle.value }));

const showSkeleton = computed(
  () => (!appStore.carsLoaded || state.loading.value) && !data.value && !state.error.value,
);
const showError = computed(() => Boolean(state.error.value) && !data.value);

// ---- 外观与偏好（本地） ----
const themeOptions = [
  { value: 'dark', label: '深色' },
  { value: 'light', label: '浅色' },
  { value: 'system', label: '跟随系统' },
];
const distanceOptions = [
  { value: 'km', label: 'km' },
  { value: 'mi', label: 'mi' },
];
const temperatureOptions = [
  { value: 'C', label: '°C' },
  { value: 'F', label: '°F' },
];

const themeModel = computed<string>({
  get: () => appStore.theme,
  set: (value) => appStore.setTheme(value as ThemeMode),
});
const distanceModel = computed<string>({
  get: () => appStore.distanceUnit,
  set: (value) => appStore.setDistanceUnit(value === 'mi' ? 'mi' : 'km'),
});
const temperatureModel = computed<string>({
  get: () => appStore.temperatureUnit,
  set: (value) => appStore.setTemperatureUnit(value === 'F' ? 'F' : 'C'),
});

const carOptions = computed(() =>
  appStore.cars.map((car) => ({
    value: String(car.id),
    label: car.name ?? car.marketingName ?? `车辆 ${car.id}`,
  })),
);
const carModel = computed<string>({
  get: () => String(appStore.currentCarId ?? ''),
  set: (value) => {
    const id = Number(value);
    if (Number.isInteger(id)) appStore.setCurrentCar(id);
  },
});

// ---- 数据源 ----
const sourceRows = computed(() => {
  const current = data.value;
  const positions = current?.tables.find((table) => table.name === 'positions')?.rowCount ?? 0;
  return [
    { label: 'TeslaMate 版本', value: current?.teslamateVersion ?? DASH },
    { label: '扩展版本', value: current?.extensionVersion ?? DASH },
    {
      label: '表 / 采样',
      value: current ? `${current.tables.length} 张 / ${formatNumber(positions)} 条` : DASH,
    },
    {
      label: '数据覆盖',
      value:
        current?.dataSpanDays !== null && current?.dataSpanDays !== undefined
          ? `${formatNumber(current.dataSpanDays, 1)} 天`
          : DASH,
    },
  ];
});

const dataRangeText = computed(() => {
  const current = data.value;
  if (!current?.dataStartDate || !current.dataEndDate) return '';
  return `数据起点 ${formatDateTime(current.dataStartDate)} → 最新 ${formatDateTime(current.dataEndDate)}（${current.timezone}）`;
});

async function testConnection(): Promise<void> {
  await Promise.all([state.run(), connState.run()]);
  const current = conn.value;
  const failed =
    Boolean(state.error.value) ||
    Boolean(current?.appDb.configured && !current.appDb.connected) ||
    Boolean(current?.teslamateDb.configured && !current.teslamateDb.connected);
  if (failed) toast.show(`连接异常：${state.error.value ?? '请查看数据源连接状态'}`);
  else toast.show('连接正常 · 数据已刷新');
}

async function refreshData(): Promise<void> {
  await Promise.all([state.run(), connState.run()]);
  if (!state.error.value) toast.show('已刷新数据质量报告');
}

// ---- 数据质量 ----
const checks = computed(() => data.value?.checks ?? []);

const fieldStats = computed(() => {
  const current = data.value;
  if (!current) return [];
  return current.fields.map((field) => ({
    ...field,
    presentRatePct: Math.max(0, Math.min(100, 100 - field.missingRatePct)),
  }));
});

const tableRows = computed(() =>
  (data.value?.tables ?? []).map((table) => ({
    label: table.name,
    value: formatNumber(table.rowCount),
    tone: table.rowCount === 0 ? ('dim' as const) : ('default' as const),
  })),
);

const aboutRows = computed(() => [
  { label: '应用版本', value: '0.2.0' },
  { label: '数据来源', value: `TeslaMate ${data.value?.teslamateVersion ?? 'v1.14'}` },
  { label: '时区', value: 'Asia/Shanghai' },
  {
    label: '距离 / 能耗单位',
    value: `${distanceUnitLabel(appStore.distanceUnit)} · ${consumptionUnitLabel(appStore.distanceUnit)}`,
  },
  { label: '报告生成', value: data.value ? formatDateTime(data.value.generatedAt) : DASH },
]);

function checkIcon(severity: 'ok' | 'warn' | 'info'): string {
  if (severity === 'warn') return 'alert';
  if (severity === 'info') return 'file';
  return 'check';
}

onMounted(() => {
  void (async () => {
    await appStore.loadCars();
    if (!appStore.currentCarId) return;
    await Promise.all([state.run(), opsState.run(), connState.run()]);
  })();
});

watch(
  () => [appStore.currentCarId, appStore.syncTick],
  () => {
    if (appStore.currentCarId) {
      void state.run();
      void opsState.run();
      void connState.run();
    }
  },
);

const sectionNav = [
  { id: 'sec-data', label: '数据源' },
  { id: 'sec-prefs', label: '外观' },
  { id: 'sec-pricing', label: '电价' },
  { id: 'sec-channel', label: '通道' },
  { id: 'sec-sync', label: '同步' },
  { id: 'sec-alerts', label: '告警' },
  { id: 'sec-quality', label: '质量' },
  { id: 'sec-maintenance', label: '保养' },
  { id: 'sec-about', label: '关于' },
];
</script>

<template>
  <section>
    <PageHeader eyebrow="Settings · System" title="设置" :subtitle="subtitle" />

    <BaseSkeleton v-if="showSkeleton" />
    <BaseStateCard
      v-else-if="showError"
      variant="error"
      title="数据质量报告加载失败"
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

    <template v-else>
      <BaseAnchorNav :items="sectionNav" />
      <div class="grid">
        <BaseCard id="sec-data" class="c6" title="数据源" meta="TeslaMate">
          <div class="conn-list" aria-label="数据库连接状态">
            <div v-for="row in connectionRows" :key="row.key" class="conn-row" :class="row.state">
              <span class="conn-dot" aria-hidden="true" />
              <span class="conn-main">
                <b>{{ row.label }}</b>
                <small>{{ row.host }} · {{ row.detail }}</small>
              </span>
              <BaseTag :tone="row.tone" :class="{ 'conn-tag-off': row.state === 'off' }">
                {{ row.statusText }}
              </BaseTag>
            </div>
          </div>
          <BaseRows :items="sourceRows" />
          <p v-if="dataRangeText" class="mini-note">{{ dataRangeText }}</p>
          <div style="display: flex; gap: 8px; margin-top: 16px">
            <BaseButton icon="db" @click="testConnection">测试连接</BaseButton>
            <BaseButton icon="refresh" @click="refreshData">刷新数据</BaseButton>
          </div>
        </BaseCard>

        <BaseCard id="sec-prefs" class="c6" title="外观与偏好" meta="本地保存">
          <div class="rows">
            <div class="row">
              <span>主题</span>
              <BaseSeg v-model="themeModel" :options="themeOptions" />
            </div>
            <div class="row">
              <span>距离单位</span>
              <BaseSeg v-model="distanceModel" :options="distanceOptions" />
            </div>
            <div class="row">
              <span>温度单位</span>
              <BaseSeg v-model="temperatureModel" :options="temperatureOptions" />
            </div>
            <div v-if="carOptions.length > 1" class="row">
              <span>默认车辆</span>
              <BaseSeg v-model="carModel" :options="carOptions" />
            </div>
            <div class="row">
              <span>能耗单位</span>
              <b>{{ consumptionUnitLabel(appStore.distanceUnit) }}</b>
            </div>
          </div>
          <p class="mini-note">
            偏好保存在浏览器本地（localStorage），不会写入 TeslaMate；单位换算仅影响展示，API
            始终输出基础单位（km / kWh / °C / Wh/km / 元）。
          </p>
        </BaseCard>

        <ChargingPricingCard id="sec-pricing" />

        <ChannelStatusCard id="sec-channel" />

        <SyncStatusCard id="sec-sync" />

        <AlertRulesCard
          id="sec-alerts"
          :rules="ops?.rules.items ?? []"
          @toggle="onToggleRule"
          @edit="onEditRule"
        />
        <AlertRecordsCard
          :alerts="ops?.alerts.items ?? []"
          :unacknowledged-count="ops?.alerts.unacknowledgedCount ?? 0"
          :evaluating="evaluating"
          @ack="onAckAlert"
          @evaluate="onEvaluateAlerts"
        />

        <BaseCard id="sec-quality" class="c6" title="数据质量" :meta="`${checks.length} 项检查`">
          <template v-if="checks.length > 0">
            <div v-for="check in checks" :key="check.code" class="chg-row static qa-row">
              <span class="chg-icon" :class="check.severity === 'warn' ? 'warn' : ''">
                <AppIcon :name="checkIcon(check.severity)" />
              </span>
              <span class="chg-main">
                <b>{{ check.title }}</b>
                <small>{{ check.detail }}</small>
              </span>
              <BaseTag :tone="check.severity === 'warn' ? 'warn' : 'info'">
                {{ check.severity === 'warn' ? '需处理' : '提示' }}
              </BaseTag>
            </div>
          </template>
          <BaseEmptyBox v-else title="所有检查通过"> 当前没有发现数据质量问题。 </BaseEmptyBox>
          <p class="mini-note">
            数据不足不是错误：缺失率超过阈值的字段会触发对应功能降级（例如续航字段稀疏时隐藏续航类卡片），不会伪造数据。
          </p>
        </BaseCard>

        <BaseCard
          class="c6"
          title="字段完整度"
          :meta="`positions × ${formatNumber(fieldStats[0]?.total ?? 0)}`"
        >
          <div class="field-stats">
            <div v-for="field in fieldStats" :key="field.field" class="field-stat">
              <div class="field-stat-hd">
                <b>{{ field.field }}</b>
                <span>
                  {{ field.missingRatePct }}% 缺失
                  <BaseTag :tone="field.degraded ? 'warn' : 'info'">
                    {{ field.degraded ? '已降级' : '正常' }}
                  </BaseTag>
                </span>
              </div>
              <div class="track">
                <div
                  class="bar"
                  :class="{ degraded: field.degraded }"
                  :style="{ width: `${field.presentRatePct}%` }"
                />
              </div>
              <small>
                非空 {{ formatNumber(field.nonNull) }} / {{ formatNumber(field.total) }} · 阈值
                {{ field.thresholdPct }}%
              </small>
            </div>
          </div>
          <p class="mini-note">缺失率 = (总数 − 非空数) ÷ 总数；阈值来自治理文档 §7.4。</p>
        </BaseCard>

        <BaseCard class="c6" title="数据规模" meta="各表行数">
          <BaseRows :items="tableRows" />
        </BaseCard>

        <BaseCard id="sec-about" class="c6" title="关于" meta="当前版本">
          <BaseRows :items="aboutRows" />
          <p class="mini-note">
            功能边界：胎压（97% 缺失）、哨兵事件、精确 BMS SOH 不做；远程控制需授权 Tesla Fleet API
            并开启 FEATURE_REMOTE_COMMAND。当前所有数据源保持只读。
          </p>
        </BaseCard>

        <MaintenanceCard
          id="sec-maintenance"
          :items="ops?.maintenance.items ?? []"
          @refresh="reloadOps"
        />
      </div>
    </template>

    <BaseSheet
      v-model:open="ruleSheetOpen"
      :title="`阈值设置 · ${ruleEdit?.name ?? ''}`"
      :desc="ruleEdit?.description"
      :fields="ruleFields"
      ok-text="保存"
      @confirm="submitRuleThreshold"
    />
  </section>
</template>

<style scoped>
.conn-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 10px;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--inset);
}
.conn-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px solid var(--line);
}
.conn-row:last-child {
  border-bottom: 0;
}
.conn-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: 0 0 7px;
  background: var(--text-3);
}
.conn-row.ok .conn-dot {
  background: var(--green);
  box-shadow: 0 0 0 3px var(--green-soft);
}
.conn-row.warn .conn-dot {
  background: var(--amber);
  box-shadow: 0 0 0 3px var(--amber-soft);
}
.conn-row.off .conn-dot {
  background: var(--text-3);
  opacity: 0.6;
}
.conn-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.conn-main b {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text);
  line-height: 1.3;
}
.conn-main small {
  font-size: 11px;
  color: var(--text-3);
  white-space: normal;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.conn-tag-off {
  opacity: 0.75;
}
.qa-row .chg-main b,
.qa-row .chg-main small {
  white-space: normal;
  overflow: visible;
  line-height: 1.5;
}
.field-stats {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.field-stat-hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
}
.field-stat-hd b {
  font-weight: 600;
  word-break: break-all;
}
.field-stat-hd > span {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-size: 12px;
}
.field-stat .track {
  height: 6px;
  border-radius: 99px;
  background: var(--inset-2);
  overflow: hidden;
  margin: 9px 0 7px;
}
.field-stat .bar {
  height: 100%;
  border-radius: 99px;
  background: var(--green);
  transition: width 0.5s var(--ease);
}
.field-stat .bar.degraded {
  background: var(--amber);
}
.field-stat small {
  font-size: 11.5px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
</style>
