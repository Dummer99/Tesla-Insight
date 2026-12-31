<script setup lang="ts">
import AppIcon from './AppIcon.vue';
import BaseButton from './BaseButton.vue';

withDefaults(
  defineProps<{
    title: string;
    description?: string;
    icon?: string;
    /** error / warn 走琥珀色告警图标底 */
    variant?: 'empty' | 'error' | 'warn';
    actionText?: string;
  }>(),
  { description: '', icon: 'layers', variant: 'empty', actionText: undefined },
);

defineEmits<{ (event: 'action'): void }>();
</script>

<template>
  <div class="state-card" :class="variant === 'empty' ? '' : 'err'">
    <div class="ico">
      <AppIcon :name="variant === 'empty' ? icon : icon === 'layers' ? 'alert' : icon" />
    </div>
    <b>{{ title }}</b>
    <p v-if="description">{{ description }}</p>
    <BaseButton v-if="actionText" @click="$emit('action')">{{ actionText }}</BaseButton>
  </div>
</template>
