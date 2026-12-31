<script setup lang="ts">
import type { OverviewAlert } from '@tesla-insight/shared';
import AppIcon from '../../../components/base/AppIcon.vue';
import BaseTag from '../../../components/base/BaseTag.vue';

defineProps<{ alerts: ReadonlyArray<OverviewAlert> }>();
defineEmits<{ (event: 'handle'): void }>();
</script>

<template>
  <div v-if="alerts.length > 0" class="alert-strip">
    <div class="alert-lead">
      <AppIcon name="alert" />
      {{ alerts.length }} 项数据待处理
    </div>
    <div class="alert-items">
      <BaseTag
        v-for="alert in alerts"
        :key="alert.code"
        :tone="alert.severity === 'warn' ? 'warn' : 'info'"
      >
        {{ alert.text }}
      </BaseTag>
    </div>
    <button class="card-link alert-link" type="button" @click="$emit('handle')">
      去处理
      <AppIcon name="arrow-r" />
    </button>
  </div>
</template>
