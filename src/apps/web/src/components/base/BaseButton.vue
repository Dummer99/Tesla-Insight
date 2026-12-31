<script setup lang="ts">
import AppIcon from './AppIcon.vue';

withDefaults(
  defineProps<{
    variant?: 'default' | 'primary' | 'ghost' | 'danger';
    size?: 'md' | 'small';
    icon?: string;
    disabled?: boolean;
    type?: 'button' | 'submit';
  }>(),
  { variant: 'default', size: 'md', icon: undefined, disabled: false, type: 'button' },
);

defineEmits<{ (event: 'click', payload: MouseEvent): void }>();
</script>

<template>
  <button
    :type="type"
    class="btn"
    :class="[variant !== 'default' ? variant : '', size === 'small' ? 'small' : '']"
    :disabled="disabled"
    :aria-disabled="disabled ? 'true' : undefined"
    @click="$emit('click', $event)"
  >
    <AppIcon v-if="icon" :name="icon" />
    <slot />
  </button>
</template>
