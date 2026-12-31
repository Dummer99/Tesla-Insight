<script setup lang="ts">
import { computed, useSlots } from 'vue';
import AppIcon from './AppIcon.vue';

const props = withDefaults(
  defineProps<{
    title?: string;
    meta?: string;
    linkText?: string;
    hoverable?: boolean;
    /** 卡片内边距变体：默认 24px（移动端 18px） */
    flush?: boolean;
  }>(),
  { title: undefined, meta: undefined, linkText: undefined, hoverable: false, flush: false },
);

defineEmits<{ (event: 'link'): void }>();

const slots = useSlots();
const hasHeader = computed(() =>
  Boolean(props.title || props.meta || props.linkText || slots['header-right']),
);
</script>

<template>
  <div class="card" :class="{ hoverable }">
    <div v-if="hasHeader" class="card-hd">
      <h3 v-if="title">{{ title }}</h3>
      <slot name="header-right">
        <button v-if="linkText" type="button" class="card-link" @click="$emit('link')">
          {{ linkText }}
          <AppIcon name="chev-r" />
        </button>
        <span v-else-if="meta" class="card-meta">{{ meta }}</span>
      </slot>
    </div>
    <slot />
  </div>
</template>
