<script setup lang="ts">
import type { AlertRuleCode, AlertRuleItem } from '@tesla-insight/shared';
import BaseButton from '../../../components/base/BaseButton.vue';
import BaseCard from '../../../components/base/BaseCard.vue';
import BaseSeg from '../../../components/base/BaseSeg.vue';

defineProps<{ rules: ReadonlyArray<AlertRuleItem> }>();
const emit = defineEmits<{
  (event: 'toggle', code: AlertRuleCode, enabled: boolean): void;
  (event: 'edit', rule: AlertRuleItem): void;
}>();

const segOptions = [
  { value: 'on', label: '开' },
  { value: 'off', label: '关' },
];
</script>

<template>
  <BaseCard
    class="c6"
    title="告警规则"
    :meta="`${rules.filter((rule) => rule.enabled).length} / ${rules.length} 开启`"
  >
    <div class="rule-list">
      <div v-for="rule in rules" :key="rule.code" class="rule-row">
        <div class="rule-main">
          <b>{{ rule.name }}</b>
          <small>{{ rule.description }}</small>
        </div>
        <div class="rule-actions">
          <BaseSeg
            :model-value="rule.enabled ? 'on' : 'off'"
            :options="segOptions"
            @update:model-value="(value) => emit('toggle', rule.code, value === 'on')"
          />
          <BaseButton size="small" variant="ghost" icon="sliders" @click="emit('edit', rule)">
            阈值
          </BaseButton>
        </div>
      </div>
    </div>
    <p class="mini-note">
      后台每 15 分钟按规则评估一次并落 app.alerts（同一规则 24
      小时内去重）；低电/长停等规则阈值可修改。
    </p>
  </BaseCard>
</template>

<style scoped>
.rule-list {
  display: flex;
  flex-direction: column;
}
.rule-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}
.rule-row:last-child {
  border-bottom: 0;
}
.rule-main {
  min-width: 0;
}
.rule-main b {
  display: block;
  font-size: 13px;
  font-weight: 600;
}
.rule-main small {
  display: block;
  font-size: 11.5px;
  color: var(--text-3);
  margin-top: 3px;
  line-height: 1.5;
}
.rule-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}
</style>
