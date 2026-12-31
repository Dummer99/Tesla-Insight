<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from './AppIcon.vue';

const props = withDefaults(
  defineProps<{
    tone?: 'default' | 'warn' | 'info' | 'live' | 'plain';
    icon?: string;
  }>(),
  { tone: 'default', icon: undefined },
);

const showDot = computed(() => props.tone !== 'plain');
</script>

<template>
  <span class="tag" :class="tone !== 'default' ? tone : ''">
    <i v-if="showDot" />
    <AppIcon v-if="icon" :name="icon" />
    <slot />
  </span>
</template>
