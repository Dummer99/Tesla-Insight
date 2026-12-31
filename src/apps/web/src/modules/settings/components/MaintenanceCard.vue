<script setup lang="ts">
import { reactive, ref } from 'vue';
import type {
  MaintenanceItem,
  MaintenanceType,
  MaintenanceUpsertRequest,
} from '@tesla-insight/shared';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseSeg from '../../../components/base/BaseSeg.vue';
import { useToast } from '../../../composables/use-toast';
import { useAppStore } from '../../../stores/app.store';
import { formatNumber } from '../../../utils/format';
import { formatMonthDay } from '../../../utils/time';
import {
  createMaintenanceRecord,
  deleteMaintenanceRecord,
  updateMaintenanceRecord,
} from '../api/maintenance.api';

defineProps<{ items: ReadonlyArray<MaintenanceItem> }>();
const emit = defineEmits<{ (event: 'refresh'): void }>();
const appStore = useAppStore();
const toast = useToast();

const TYPE_LABELS: Record<MaintenanceType, string> = {
  maintenance: '保养',
  insurance: '保险',
  inspection: '年检',
  other: '其他',
};
const typeOptions = (Object.keys(TYPE_LABELS) as MaintenanceType[]).map((value) => ({
  value,
  label: TYPE_LABELS[value],
}));

type SheetMode = 'closed' | 'create' | 'edit' | 'delete';
const sheetMode = ref<SheetMode>('closed');
const editingId = ref<number | null>(null);
const saving = ref(false);

const form = reactive({
  type: 'maintenance' as MaintenanceType,
  title: '',
  performedAt: '',
  dueAt: '',
  odometerKm: '',
  dueOdometerKm: '',
  costYuan: '',
  note: '',
});

function toDateInput(iso: string | null): string {
  if (!iso) return '';
  // 以 Asia/Shanghai 本地日期（UTC+8）展示，与 <input type="date"> 的 YYYY-MM-DD 对齐
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function resetForm(): void {
  form.type = 'maintenance';
  form.title = '';
  form.performedAt = '';
  form.dueAt = '';
  form.odometerKm = '';
  form.dueOdometerKm = '';
  form.costYuan = '';
  form.note = '';
}

function openCreate(): void {
  editingId.value = null;
  resetForm();
  sheetMode.value = 'create';
}

function openEdit(item: MaintenanceItem): void {
  editingId.value = item.id;
  form.type = item.type;
  form.title = item.title;
  form.performedAt = toDateInput(item.performedAt);
  form.dueAt = toDateInput(item.dueAt);
  form.odometerKm = item.odometerKm !== null ? String(item.odometerKm) : '';
  form.dueOdometerKm = item.dueOdometerKm !== null ? String(item.dueOdometerKm) : '';
  form.costYuan = item.costYuan !== null ? String(item.costYuan) : '';
  form.note = item.note ?? '';
  sheetMode.value = 'edit';
}

function closeSheet(): void {
  sheetMode.value = 'closed';
}

function parseNullableNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : Number.NaN;
}

function dateInputToIso(raw: string): string | null {
  if (!raw) return null;
  return `${raw}T00:00:00+08:00`;
}

function buildBody(): MaintenanceUpsertRequest | null {
  if (!form.title.trim()) {
    toast.show('请填写标题');
    return null;
  }
  const odometerKm = parseNullableNumber(form.odometerKm);
  const dueOdometerKm = parseNullableNumber(form.dueOdometerKm);
  const costYuan = parseNullableNumber(form.costYuan);
  if (Number.isNaN(odometerKm) || Number.isNaN(dueOdometerKm) || Number.isNaN(costYuan)) {
    toast.show('里程与费用需为非负数字');
    return null;
  }
  return {
    type: form.type,
    title: form.title.trim(),
    performedAt: dateInputToIso(form.performedAt),
    dueAt: dateInputToIso(form.dueAt),
    odometerKm,
    dueOdometerKm,
    costYuan,
    note: form.note.trim() ? form.note.trim() : null,
  };
}

async function save(): Promise<void> {
  const carId = appStore.currentCarId;
  const body = buildBody();
  if (!carId || !body || saving.value) return;
  saving.value = true;
  try {
    if (sheetMode.value === 'edit' && editingId.value !== null) {
      await updateMaintenanceRecord(carId, editingId.value, body);
      toast.show('已更新记录');
    } else {
      await createMaintenanceRecord(carId, body);
      toast.show('已新增记录');
    }
    closeSheet();
    emit('refresh');
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '保存失败');
  } finally {
    saving.value = false;
  }
}

async function confirmDelete(): Promise<void> {
  const carId = appStore.currentCarId;
  if (!carId || editingId.value === null || saving.value) return;
  saving.value = true;
  try {
    await deleteMaintenanceRecord(carId, editingId.value);
    toast.show('已删除记录');
    closeSheet();
    emit('refresh');
  } catch (error) {
    toast.show(error instanceof Error ? error.message : '删除失败');
  } finally {
    saving.value = false;
  }
}

function dueText(item: MaintenanceItem): string {
  if (item.dueAt) return `到期 ${formatMonthDay(item.dueAt)}`;
  if (item.dueOdometerKm !== null) {
    return `到期 ${formatNumber(item.dueOdometerKm)} km`;
  }
  return '无到期设置';
}
</script>

<template>
  <BaseCard class="c12" title="保养 / 保险 / 年检" :meta="`${items.length} 条记录`">
    <template #header-right>
      <BaseButton size="small" icon="plus" @click="openCreate">新增记录</BaseButton>
    </template>

    <template v-if="items.length > 0">
      <div v-for="item in items" :key="item.id" class="chg-row static mt-row">
        <span
          class="chg-icon"
          :class="item.type === 'maintenance' ? '' : item.type === 'insurance' ? 'dc' : ''"
        >
          <span style="font-size: 11px; font-weight: 700">{{ TYPE_LABELS[item.type] }}</span>
        </span>
        <span class="chg-main">
          <b>{{ item.title }}</b>
          <small>
            {{ dueText(item) }}
            <template v-if="item.performedAt">
              · 上次 {{ formatMonthDay(item.performedAt) }}</template
            >
            <template v-if="item.costYuan !== null">
              · ¥ {{ formatNumber(item.costYuan, 2) }}</template
            >
            <template v-if="item.note"> · {{ item.note }}</template>
          </small>
        </span>
        <div class="mt-actions">
          <BaseButton size="small" variant="ghost" icon="edit" @click="openEdit(item)"
            >编辑</BaseButton
          >
          <BaseButton
            size="small"
            variant="ghost"
            icon="trash"
            @click="
              editingId = item.id;
              sheetMode = 'delete';
            "
          >
            删除
          </BaseButton>
        </div>
      </div>
    </template>
    <BaseEmptyBox v-else title="暂无记录">
      手工录入保养、保险与年检信息，系统会在到期前按告警规则提醒（默认提前 7 / 30 天）。
    </BaseEmptyBox>
    <p class="mini-note">
      记录写入 app.maintenance_records（不触碰 TeslaMate 原表）；到期日/到期里程由「告警规则」中的
      MAINTENANCE_DUE / INSURANCE_EXPIRY / INSPECTION_EXPIRY 评估。
    </p>

    <!-- 新增 / 编辑表单 -->
    <div
      class="sheet-wrap"
      :class="{ on: sheetMode === 'create' || sheetMode === 'edit' }"
      :aria-hidden="sheetMode === 'create' || sheetMode === 'edit' ? 'false' : 'true'"
      @click.self="closeSheet"
    >
      <div
        class="sheet"
        role="dialog"
        aria-modal="true"
        :aria-label="sheetMode === 'edit' ? '编辑记录' : '新增记录'"
      >
        <h4>{{ sheetMode === 'edit' ? '编辑记录' : '新增记录' }}</h4>
        <p>保存到 app.maintenance_records；日期按 Asia/Shanghai 自然日。</p>
        <div class="fields">
          <div class="field">
            <label>类型</label>
            <BaseSeg v-model="form.type" :options="typeOptions" />
          </div>
          <div class="field">
            <label for="mt-title">标题</label>
            <input
              id="mt-title"
              v-model="form.title"
              type="text"
              placeholder="例如 更换空调滤芯"
              aria-label="标题"
            />
          </div>
          <div class="field">
            <label for="mt-performed">上次日期（可选）</label>
            <input id="mt-performed" v-model="form.performedAt" type="date" aria-label="上次日期" />
          </div>
          <div class="field">
            <label for="mt-due">到期日期（可选）</label>
            <input id="mt-due" v-model="form.dueAt" type="date" aria-label="到期日期" />
          </div>
          <div class="field">
            <label for="mt-odo">当前里程 km（可选）</label>
            <input
              id="mt-odo"
              v-model="form.odometerKm"
              inputmode="decimal"
              placeholder="例如 19877"
              aria-label="当前里程"
            />
          </div>
          <div class="field">
            <label for="mt-due-odo">到期里程 km（可选）</label>
            <input
              id="mt-due-odo"
              v-model="form.dueOdometerKm"
              inputmode="decimal"
              placeholder="例如 25000"
              aria-label="到期里程"
            />
          </div>
          <div class="field">
            <label for="mt-cost">费用 元（可选）</label>
            <input
              id="mt-cost"
              v-model="form.costYuan"
              inputmode="decimal"
              placeholder="例如 950"
              aria-label="费用"
            />
          </div>
          <div class="field">
            <label for="mt-note">备注（可选）</label>
            <input
              id="mt-note"
              v-model="form.note"
              type="text"
              placeholder="例如 4S 店"
              aria-label="备注"
            />
          </div>
        </div>
        <div class="sheet-actions">
          <BaseButton variant="ghost" @click="closeSheet">取消</BaseButton>
          <BaseButton variant="primary" :disabled="saving" @click="save">
            {{ saving ? '保存中…' : '保存' }}
          </BaseButton>
        </div>
      </div>
    </div>

    <!-- 删除确认 -->
    <div
      class="sheet-wrap"
      :class="{ on: sheetMode === 'delete' }"
      :aria-hidden="sheetMode === 'delete' ? 'false' : 'true'"
      @click.self="closeSheet"
    >
      <div class="sheet" role="dialog" aria-modal="true" aria-label="删除记录">
        <h4>删除记录</h4>
        <p>删除后无法恢复，对应的到期提醒将不再触发。</p>
        <div class="sheet-actions">
          <BaseButton variant="ghost" @click="closeSheet">取消</BaseButton>
          <BaseButton variant="danger" :disabled="saving" @click="confirmDelete">
            {{ saving ? '删除中…' : '确认删除' }}
          </BaseButton>
        </div>
      </div>
    </div>
  </BaseCard>
</template>

<style scoped>
.alert-row .chg-main small,
.mt-row .chg-main small {
  white-space: normal;
}
.mt-actions {
  display: flex;
  gap: 4px;
  flex: 0 0 auto;
}
.field .seg {
  flex: 0 0 auto;
}
</style>
