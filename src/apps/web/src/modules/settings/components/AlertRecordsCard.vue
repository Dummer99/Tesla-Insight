<script setup lang="ts">
import type { AlertItem } from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseEmptyBox from '../../../components/base/BaseEmptyBox.vue';
import BaseTag from '../../../components/base/BaseTag.vue';
import { formatDateTime } from '../../../utils/time';

defineProps<{
  alerts: ReadonlyArray<AlertItem>;
  unacknowledgedCount: number;
  evaluating: boolean;
}>();

const emit = defineEmits<{ (event: 'ack', id: number): void; (event: 'evaluate'): void }>();

const RULE_LABELS: Record<string, string> = {
  LOW_BATTERY: '低电量',
  CHARGING_INCOMPLETE: '充电未闭环',
  LONG_PARKED: '长时间停放',
  SOH_DROP: 'SOH 下降',
  MAINTENANCE_DUE: '保养到期',
  INSURANCE_EXPIRY: '保险到期',
  INSPECTION_EXPIRY: '年检到期',
};
</script>

<template>
  <BaseCard class="c6" title="告警记录" :meta="`未确认 ${unacknowledgedCount}`">
    <template #header-right>
      <div class="records-hd">
        <span class="card-meta">未确认 {{ unacknowledgedCount }}</span>
        <BaseButton
          size="small"
          variant="ghost"
          icon="refresh"
          :disabled="evaluating"
          @click="emit('evaluate')"
        >
          {{ evaluating ? '评估中…' : '立即评估' }}
        </BaseButton>
      </div>
    </template>

    <template v-if="alerts.length > 0">
      <div v-for="alert in alerts" :key="alert.id" class="chg-row static alert-row">
        <span class="chg-icon" :class="alert.severity === 'warn' ? 'warn' : ''">
          <AppIcon :name="alert.severity === 'warn' ? 'alert' : 'info'" />
        </span>
        <span class="chg-main">
          <b>{{ alert.message }}</b>
          <small>
            {{ formatDateTime(alert.triggeredAt) }} ·
            {{ RULE_LABELS[alert.ruleCode] ?? alert.ruleCode }}
          </small>
        </span>
        <BaseButton
          v-if="alert.acknowledgedAt === null"
          size="small"
          @click="emit('ack', alert.id)"
        >
          确认
        </BaseButton>
        <BaseTag v-else tone="info">已确认</BaseTag>
      </div>
    </template>
    <BaseEmptyBox v-else title="暂无告警">
      当前没有触发的告警；可点击「立即评估」手动运行规则。
    </BaseEmptyBox>
    <p class="mini-note">
      告警由后端规则引擎评估产生并写入 app.alerts；配置飞书 / 企业微信 Webhook 后同时推送（环境变量
      FEISHU_WEBHOOK_URL / WECOM_WEBHOOK_URL）。
    </p>
  </BaseCard>
</template>

<style scoped>
.records-hd {
  display: flex;
  align-items: center;
  gap: 8px;
}
.alert-row .chg-main small {
  white-space: normal;
}
</style>
