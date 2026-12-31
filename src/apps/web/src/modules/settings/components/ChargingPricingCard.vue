<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type {
  ChargingGeofenceItem,
  ChargingGeofenceListResponse,
  ChargingSettingsResponse,
  TouRateItem,
  TouRateListResponse,
} from '@tesla-insight/shared';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseSheet from '../../../components/base/BaseSheet.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import type { SheetField } from '../../../components/base/base.types';
import { useAsyncData } from '../../../composables/use-async-data';
import { useToast } from '../../../composables/use-toast';
import { formatNumber } from '../../../utils/format';
import {
  createChargingGeofence,
  createTouRate,
  deleteChargingGeofence,
  deleteTouRate,
  getChargingGeofences,
  getChargingSettings,
  getTouRates,
  updateChargingGeofence,
  updateChargingSettings,
  updateTouRate,
} from '../api/charging-cost.api';

interface PricingBundle {
  geofences: ChargingGeofenceListResponse;
  rates: TouRateListResponse;
  settings: ChargingSettingsResponse;
}

const toast = useToast();
const state = useAsyncData<PricingBundle>(async () => {
  const [geofences, rates, settings] = await Promise.all([
    getChargingGeofences(),
    getTouRates(),
    getChargingSettings(),
  ]);
  return { geofences, rates, settings };
});

const geofences = computed<ChargingGeofenceItem[]>(() => state.data.value?.geofences.items ?? []);
const rates = computed<TouRateItem[]>(() => state.data.value?.rates.items ?? []);
const defaultRate = computed<number | null>(() => state.data.value?.settings.defaultRate ?? null);

const metaText = computed(() => {
  if (!state.data.value) return state.loading.value ? '加载中…' : '未配置';
  const rateText =
    defaultRate.value !== null ? `¥ ${formatNumber(defaultRate.value, 4)}/kWh` : '未设置';
  return `${geofences.value.length} 个围栏 · ${rates.value.length} 条时段规则 · 默认电价 ${rateText}`;
});

// ---------- 快速三档电价（与原型一致：谷 / 平 / 峰） ----------
const QUICK_TIERS = [
  { id: 'gu', label: '谷时 00:00 – 08:00（元/kWh）', hourStart: 0, hourEnd: 8, name: '谷' },
  { id: 'ping', label: '平时 08:00 – 18:00（元/kWh）', hourStart: 8, hourEnd: 18, name: '平' },
  { id: 'feng', label: '峰时 18:00 – 24:00（元/kWh）', hourStart: 18, hourEnd: 24, name: '峰' },
] as const;

function findGlobalRule(hourStart: number, hourEnd: number): TouRateItem | undefined {
  return rates.value.find(
    (rule) => rule.geofenceId === null && rule.hourStart === hourStart && rule.hourEnd === hourEnd,
  );
}

function quickFieldValue(hourStart: number, hourEnd: number): string {
  const rule = findGlobalRule(hourStart, hourEnd);
  return rule ? String(rule.rate) : '';
}

// ---------- 弹层状态机 ----------
type SheetMode =
  'closed' | 'quick' | 'geofence' | 'rate' | 'defaultRate' | 'deleteGeofence' | 'deleteRate';

const sheetMode = ref<SheetMode>('closed');
const editingGeofence = ref<ChargingGeofenceItem | null>(null);
const editingRate = ref<TouRateItem | null>(null);
const saving = ref(false);

const sheetOpen = computed<boolean>({
  get: () => sheetMode.value !== 'closed',
  set: (open) => {
    if (!open) closeSheet();
  },
});

function closeSheet(): void {
  sheetMode.value = 'closed';
  editingGeofence.value = null;
  editingRate.value = null;
}

const sheetTitle = computed(() => {
  switch (sheetMode.value) {
    case 'quick':
      return '三档电价（全局）';
    case 'geofence':
      return editingGeofence.value ? '编辑围栏' : '新增围栏';
    case 'rate':
      return editingRate.value ? '编辑时段规则' : '新增时段规则';
    case 'defaultRate':
      return '默认电价';
    case 'deleteGeofence':
      return `删除围栏 · ${editingGeofence.value?.name ?? ''}`;
    case 'deleteRate':
      return `删除时段规则 · ${editingRate.value ? rateTitle(editingRate.value) : ''}`;
    default:
      return '';
  }
});

const sheetDesc = computed(() => {
  switch (sheetMode.value) {
    case 'quick':
      return '一键维护全局 谷 / 平 / 峰 三档时段电价（Asia/Shanghai）；保存后所有未覆盖的充电按小时电量自动计价。';
    case 'geofence':
      return '围栏写入 app.charging_geofences；充电起始位置落在半径内即命中（多个命中取半径最小者）。固定电价与服务费可留空。';
    case 'rate':
      return '规则写入 app.tou_rates；小时区间为左闭右开 [开始, 结束)，同一作用域内不允许与已有规则重叠。';
    case 'defaultRate':
      return '未匹配围栏与时段规则时的兜底电价（元/kWh）；留空表示清除默认电价。';
    case 'deleteGeofence':
      return `将同时删除其下 ${editingGeofence.value?.ruleCount ?? 0} 条时段规则，删除后不可恢复；历史充电费用会按剩余配置重新计算。`;
    case 'deleteRate':
      return '删除后不可恢复；相关充电记录的费用会按剩余配置重新计算。';
    default:
      return '';
  }
});

const sheetOkText = computed(() => {
  if (sheetMode.value === 'deleteGeofence' || sheetMode.value === 'deleteRate') return '删除';
  return saving.value ? '保存中…' : '保存';
});

const sheetDanger = computed(
  () => sheetMode.value === 'deleteGeofence' || sheetMode.value === 'deleteRate',
);

const geofenceOptions = computed(() => [
  { value: '', label: '全局（不限围栏）' },
  ...geofences.value.map((geofence) => ({ value: String(geofence.id), label: geofence.name })),
]);

const applyToDcOptions = [
  { value: 'true', label: '是' },
  { value: 'false', label: '否' },
];

const sheetFields = computed<SheetField[]>(() => {
  switch (sheetMode.value) {
    case 'quick':
      return QUICK_TIERS.map((tier) => ({
        id: tier.id,
        label: tier.label,
        value: quickFieldValue(tier.hourStart, tier.hourEnd),
        inputmode: 'decimal' as const,
        placeholder: '例如 0.32',
      }));
    case 'geofence': {
      const geofence = editingGeofence.value;
      return [
        {
          id: 'name',
          label: '名称',
          value: geofence?.name ?? '',
          inputmode: 'text',
          placeholder: '例如 家充 / 公司',
        },
        {
          id: 'latitude',
          label: '纬度（WGS84）',
          value: geofence ? String(geofence.latitude) : '',
          placeholder: '例如 34.253648',
        },
        {
          id: 'longitude',
          label: '经度（WGS84）',
          value: geofence ? String(geofence.longitude) : '',
          placeholder: '例如 120.165182',
        },
        {
          id: 'radiusM',
          label: '半径（米）',
          value: geofence ? String(geofence.radiusM) : '200',
          inputmode: 'numeric',
          placeholder: '10 – 5000',
        },
        {
          id: 'costPerUnit',
          label: '固定电价（元/kWh，可选）',
          value:
            geofence?.costPerUnit !== null && geofence?.costPerUnit !== undefined
              ? String(geofence.costPerUnit)
              : '',
          placeholder: '留空则使用时段规则 / 默认电价',
        },
        {
          id: 'sessionFee',
          label: '单次服务费（元，可选）',
          value:
            geofence?.sessionFee !== null && geofence?.sessionFee !== undefined
              ? String(geofence.sessionFee)
              : '',
          placeholder: '命中该围栏时加收一次',
        },
      ];
    }
    case 'rate': {
      const rule = editingRate.value;
      return [
        {
          id: 'geofenceId',
          label: '作用域',
          value: rule?.geofenceId != null ? String(rule.geofenceId) : '',
          options: geofenceOptions.value,
        },
        {
          id: 'hourStart',
          label: '开始小时（0 – 23）',
          value: rule ? String(rule.hourStart) : '0',
          inputmode: 'numeric',
          placeholder: '例如 0',
        },
        {
          id: 'hourEnd',
          label: '结束小时（1 – 24，不含）',
          value: rule ? String(rule.hourEnd) : '8',
          inputmode: 'numeric',
          placeholder: '例如 8',
        },
        {
          id: 'rate',
          label: '电价（元/kWh）',
          value: rule ? String(rule.rate) : '',
          placeholder: '例如 0.58',
        },
        {
          id: 'label',
          label: '价段标签（可选）',
          value: rule?.label ?? '',
          inputmode: 'text',
          placeholder: '例如 谷 / 平 / 峰',
        },
        {
          id: 'applyToDc',
          label: '适用于直流快充',
          value: rule ? String(rule.applyToDc) : 'true',
          options: applyToDcOptions,
        },
      ];
    }
    case 'defaultRate':
      return [
        {
          id: 'defaultRate',
          label: '默认电价（元/kWh）',
          value: defaultRate.value !== null ? String(defaultRate.value) : '',
          placeholder: '留空表示未设置',
        },
      ];
    default:
      return [];
  }
});

// ---------- 显示辅助 ----------
function formatWeekdayMask(mask: number): string {
  if (mask === 127) return '每天';
  const names = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  return names.filter((_, index) => (mask & (1 << index)) !== 0).join('、') || '—';
}

function hourRange(rule: TouRateItem): string {
  return `${String(rule.hourStart).padStart(2, '0')}:00 – ${String(rule.hourEnd).padStart(2, '0')}:00`;
}

function rateTitle(rule: TouRateItem): string {
  const scope =
    rule.geofenceId === null ? '全局' : (rule.geofenceName ?? `围栏 #${rule.geofenceId}`);
  const label = rule.label ? `${rule.label} · ` : '';
  return `${scope} · ${label}${hourRange(rule)} · ¥ ${formatNumber(rule.rate, 4)}/kWh`;
}

function rateMeta(rule: TouRateItem): string {
  return `${formatWeekdayMask(rule.weekdayMask)} · ${rule.applyToDc ? '适用交流 + 直流' : '仅适用交流'}`;
}

function geofenceTitle(geofence: ChargingGeofenceItem): string {
  return `${geofence.name} · 半径 ${geofence.radiusM} m`;
}

function geofenceMeta(geofence: ChargingGeofenceItem): string {
  const parts: string[] = [`${geofence.latitude.toFixed(5)}, ${geofence.longitude.toFixed(5)}`];
  if (geofence.costPerUnit !== null) {
    parts.push(`固定 ¥${formatNumber(geofence.costPerUnit, 4)}/kWh`);
  }
  if (geofence.sessionFee !== null) {
    parts.push(`服务费 ¥${formatNumber(geofence.sessionFee, 2)}/次`);
  }
  parts.push(`${geofence.ruleCount} 条时段规则`);
  return parts.join(' · ');
}

// ---------- 打开弹层 ----------
function openQuick(): void {
  editingGeofence.value = null;
  editingRate.value = null;
  sheetMode.value = 'quick';
}

function openCreateGeofence(): void {
  editingGeofence.value = null;
  sheetMode.value = 'geofence';
}

function openEditGeofence(geofence: ChargingGeofenceItem): void {
  editingGeofence.value = geofence;
  sheetMode.value = 'geofence';
}

function openDeleteGeofence(geofence: ChargingGeofenceItem): void {
  editingGeofence.value = geofence;
  sheetMode.value = 'deleteGeofence';
}

function openCreateRate(): void {
  editingRate.value = null;
  sheetMode.value = 'rate';
}

function openEditRate(rule: TouRateItem): void {
  editingRate.value = rule;
  sheetMode.value = 'rate';
}

function openDeleteRate(rule: TouRateItem): void {
  editingRate.value = rule;
  sheetMode.value = 'deleteRate';
}

function openDefaultRate(): void {
  sheetMode.value = 'defaultRate';
}

// ---------- 解析与提交 ----------
function parseNumber(raw: string | undefined): number | null {
  const trimmed = (raw ?? '').trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function failMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

async function submitQuick(values: Record<string, string>): Promise<void> {
  const tiers = QUICK_TIERS.map((tier) => {
    const rate = parseNumber(values[tier.id]);
    return { ...tier, rate };
  });
  if (tiers.some((tier) => tier.rate === null || Number.isNaN(tier.rate) || tier.rate < 0)) {
    toast.show('请填写三档有效的非负电价（谷 / 平 / 峰）');
    return;
  }
  for (const tier of tiers) {
    const conflict = rates.value.find(
      (rule) =>
        rule.geofenceId === null &&
        rule.hourStart < tier.hourEnd &&
        tier.hourStart < rule.hourEnd &&
        !(rule.hourStart === tier.hourStart && rule.hourEnd === tier.hourEnd),
    );
    if (conflict) {
      toast.show(`全局规则 ${hourRange(conflict)} 与三档时段重叠，请先调整或删除该规则`);
      return;
    }
  }

  saving.value = true;
  try {
    for (const tier of tiers) {
      const rate = tier.rate as number;
      const existing = findGlobalRule(tier.hourStart, tier.hourEnd);
      if (existing) {
        await updateTouRate(existing.id, {
          geofenceId: null,
          hourStart: tier.hourStart,
          hourEnd: tier.hourEnd,
          rate,
          weekdayMask: existing.weekdayMask,
          applyToDc: existing.applyToDc,
          label: tier.name,
        });
      } else {
        await createTouRate({
          geofenceId: null,
          hourStart: tier.hourStart,
          hourEnd: tier.hourEnd,
          rate,
          label: tier.name,
        });
      }
    }
    toast.show('已保存三档电价');
    await state.run();
  } catch (error) {
    toast.show(failMessage(error, '电价保存失败'));
  } finally {
    saving.value = false;
  }
}

async function submitGeofence(values: Record<string, string>): Promise<void> {
  const name = (values.name ?? '').trim();
  const latitude = parseNumber(values.latitude);
  const longitude = parseNumber(values.longitude);
  const radiusM = parseNumber(values.radiusM);
  const costPerUnit = parseNumber(values.costPerUnit);
  const sessionFee = parseNumber(values.sessionFee);
  if (!name) {
    toast.show('请填写围栏名称');
    return;
  }
  if (
    latitude === null ||
    longitude === null ||
    Number.isNaN(latitude) ||
    Number.isNaN(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    toast.show('请填写有效的纬度（-90–90）与经度（-180–180）');
    return;
  }
  if (radiusM === null || Number.isNaN(radiusM) || radiusM < 10 || radiusM > 5000) {
    toast.show('半径需为 10–5000 米的整数');
    return;
  }
  if (
    Number.isNaN(costPerUnit) ||
    Number.isNaN(sessionFee) ||
    (costPerUnit !== null && costPerUnit < 0) ||
    (sessionFee !== null && sessionFee < 0)
  ) {
    toast.show('固定电价与服务费需为非负数字（可留空）');
    return;
  }

  const body = {
    name,
    latitude,
    longitude,
    radiusM: Math.round(radiusM),
    costPerUnit,
    sessionFee,
  };
  saving.value = true;
  try {
    if (editingGeofence.value) {
      await updateChargingGeofence(editingGeofence.value.id, body);
      toast.show('围栏已更新');
    } else {
      await createChargingGeofence(body);
      toast.show('围栏已新增');
    }
    closeSheet();
    await state.run();
  } catch (error) {
    toast.show(failMessage(error, '围栏保存失败'));
  } finally {
    saving.value = false;
  }
}

async function submitRate(values: Record<string, string>): Promise<void> {
  const scopeRaw = (values.geofenceId ?? '').trim();
  const geofenceId = scopeRaw === '' ? null : Number(scopeRaw);
  const hourStart = parseNumber(values.hourStart);
  const hourEnd = parseNumber(values.hourEnd);
  const rate = parseNumber(values.rate);
  const label = (values.label ?? '').trim();
  const applyToDc = values.applyToDc !== 'false';
  if (
    hourStart === null ||
    hourEnd === null ||
    !Number.isInteger(hourStart) ||
    !Number.isInteger(hourEnd) ||
    hourStart < 0 ||
    hourStart > 23 ||
    hourEnd < 1 ||
    hourEnd > 24 ||
    hourEnd <= hourStart
  ) {
    toast.show('小时需为整数且满足 0 ≤ 开始 < 结束 ≤ 24');
    return;
  }
  if (rate === null || Number.isNaN(rate) || rate < 0) {
    toast.show('请填写有效的非负电价');
    return;
  }
  const body = {
    geofenceId,
    hourStart,
    hourEnd,
    rate,
    label: label === '' ? null : label,
    applyToDc,
    weekdayMask: editingRate.value?.weekdayMask ?? 127,
  };
  saving.value = true;
  try {
    if (editingRate.value) {
      await updateTouRate(editingRate.value.id, body);
      toast.show('时段规则已更新');
    } else {
      await createTouRate(body);
      toast.show('时段规则已新增');
    }
    closeSheet();
    await state.run();
  } catch (error) {
    toast.show(failMessage(error, '时段规则保存失败'));
  } finally {
    saving.value = false;
  }
}

async function submitDefaultRate(values: Record<string, string>): Promise<void> {
  const raw = (values.defaultRate ?? '').trim();
  const parsed = raw === '' ? null : Number(raw);
  if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) {
    toast.show('默认电价需为非负数字或留空');
    return;
  }
  saving.value = true;
  try {
    await updateChargingSettings({ defaultRate: parsed });
    toast.show(parsed === null ? '已清除默认电价' : '默认电价已保存');
    closeSheet();
    await state.run();
  } catch (error) {
    toast.show(failMessage(error, '默认电价保存失败'));
  } finally {
    saving.value = false;
  }
}

async function submitDeleteGeofence(): Promise<void> {
  const geofence = editingGeofence.value;
  if (!geofence || saving.value) return;
  saving.value = true;
  try {
    const result = await deleteChargingGeofence(geofence.id);
    toast.show(
      result.removedRules > 0 ? `已删除围栏及其 ${result.removedRules} 条时段规则` : '已删除围栏',
    );
    closeSheet();
    await state.run();
  } catch (error) {
    toast.show(failMessage(error, '删除失败'));
  } finally {
    saving.value = false;
  }
}

async function submitDeleteRate(): Promise<void> {
  const rule = editingRate.value;
  if (!rule || saving.value) return;
  saving.value = true;
  try {
    await deleteTouRate(rule.id);
    toast.show('时段规则已删除');
    closeSheet();
    await state.run();
  } catch (error) {
    toast.show(failMessage(error, '删除失败'));
  } finally {
    saving.value = false;
  }
}

function onSheetConfirm(values: Record<string, string>): void {
  switch (sheetMode.value) {
    case 'quick':
      void submitQuick(values);
      break;
    case 'geofence':
      void submitGeofence(values);
      break;
    case 'rate':
      void submitRate(values);
      break;
    case 'defaultRate':
      void submitDefaultRate(values);
      break;
    case 'deleteGeofence':
      void submitDeleteGeofence();
      break;
    case 'deleteRate':
      void submitDeleteRate();
      break;
    default:
      break;
  }
}

onMounted(() => {
  void state.run();
});
</script>

<template>
  <BaseCard class="c12" title="电价与围栏" :meta="metaText">
    <template #header-right>
      <div class="pricing-hd">
        <span class="card-meta">{{ metaText }}</span>
        <BaseButton size="small" variant="ghost" icon="sliders" @click="openQuick">
          三档电价
        </BaseButton>
        <BaseButton size="small" icon="plus" @click="openCreateGeofence">新增围栏</BaseButton>
        <BaseButton size="small" icon="plus" @click="openCreateRate">新增时段</BaseButton>
      </div>
    </template>

    <p v-if="state.loading.value && !state.data.value" class="mini-note">正在读取电价配置…</p>
    <template v-else-if="state.error.value && !state.data.value">
      <BaseEmptyBox title="电价配置加载失败">{{ state.error.value }}</BaseEmptyBox>
      <div class="pricing-retry">
        <BaseButton size="small" icon="refresh" @click="state.run">重试</BaseButton>
      </div>
    </template>
    <div v-else class="pricing-cols">
      <section class="pricing-sec">
        <div class="pricing-sec-hd">
          <b>地理围栏</b>
          <span>{{ geofences.length }} 个</span>
        </div>
        <template v-if="geofences.length > 0">
          <div v-for="geofence in geofences" :key="geofence.id" class="pricing-row">
            <span class="pricing-main">
              <b>{{ geofenceTitle(geofence) }}</b>
              <small>{{ geofenceMeta(geofence) }}</small>
            </span>
            <span class="pricing-actions">
              <BaseButton
                size="small"
                variant="ghost"
                icon="edit"
                @click="openEditGeofence(geofence)"
              >
                编辑
              </BaseButton>
              <BaseButton
                size="small"
                variant="ghost"
                icon="trash"
                @click="openDeleteGeofence(geofence)"
              >
                删除
              </BaseButton>
            </span>
          </div>
        </template>
        <BaseEmptyBox v-else title="尚未添加围栏">
          充电起始位置落在围栏半径内时，优先使用该围栏的时段规则 / 固定电价，并可加收一次服务费。
        </BaseEmptyBox>

        <div class="pricing-default">
          <span class="pricing-main">
            <b>默认电价</b>
            <small>未匹配围栏与时段规则时的兜底电价</small>
          </span>
          <div class="pricing-default-val">
            <b :class="{ dim: defaultRate === null }">
              {{ defaultRate !== null ? `¥ ${formatNumber(defaultRate, 4)}/kWh` : '未设置' }}
            </b>
            <BaseButton size="small" variant="ghost" icon="sliders" @click="openDefaultRate">
              修改
            </BaseButton>
          </div>
        </div>
      </section>

      <section class="pricing-sec">
        <div class="pricing-sec-hd">
          <b>分时时段规则</b>
          <span>{{ rates.length }} 条</span>
        </div>
        <template v-if="rates.length > 0">
          <div v-for="rule in rates" :key="rule.id" class="pricing-row">
            <span class="pricing-main">
              <b>
                <BaseTag v-if="rule.label" tone="info">{{ rule.label }}</BaseTag>
                {{ rateTitle(rule) }}
              </b>
              <small>{{ rateMeta(rule) }}</small>
            </span>
            <span class="pricing-actions">
              <BaseButton size="small" variant="ghost" icon="edit" @click="openEditRate(rule)">
                编辑
              </BaseButton>
              <BaseButton size="small" variant="ghost" icon="trash" @click="openDeleteRate(rule)">
                删除
              </BaseButton>
            </span>
          </div>
        </template>
        <BaseEmptyBox v-else title="尚未配置时段规则">
          可点击右上角「三档电价」快速配置 谷 / 平 / 峰，或新增自定义时段规则（小时按
          Asia/Shanghai）。
        </BaseEmptyBox>
      </section>
    </div>

    <p class="mini-note">
      配置写入 app.charging_geofences / app.tou_rates / app.charging_settings（不修改 TeslaMate
      公开表）。按采样时刻累计电量差分逐小时计价；费用优先级：手工覆盖 &gt; TeslaMate 覆盖 &gt;
      应用分时电价 &gt; TeslaMate 分时电价 &gt; 原生费用。
    </p>

    <BaseSheet
      v-model:open="sheetOpen"
      :title="sheetTitle"
      :desc="sheetDesc"
      :fields="sheetFields"
      :ok-text="sheetOkText"
      :danger="sheetDanger"
      @confirm="onSheetConfirm"
    />
  </BaseCard>
</template>

<style scoped>
.pricing-hd {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}
.pricing-cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 24px;
}
.pricing-sec {
  min-width: 0;
}
.pricing-sec-hd {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 4px;
}
.pricing-sec-hd b {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-2);
}
.pricing-sec-hd span {
  font-size: 11.5px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.pricing-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}
.pricing-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.pricing-main b {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.45;
}
.pricing-main small {
  font-size: 11.5px;
  color: var(--text-3);
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
  word-break: break-word;
}
.pricing-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: 0 0 auto;
}
.pricing-default {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 0 2px;
}
.pricing-default-val {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}
.pricing-default-val b {
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.pricing-retry {
  margin-top: 10px;
}
@media (max-width: 950px) {
  .pricing-cols {
    grid-template-columns: 1fr;
  }
  .pricing-hd .card-meta {
    display: none;
  }
}
</style>
