<script setup lang="ts">
import type { RowItem } from './base.types';

defineProps<{ items: ReadonlyArray<RowItem> }>();

const TONE_COLORS: Record<string, string> = {
  green: 'var(--green)',
  amber: 'var(--amber)',
  red: 'var(--accent-2)',
};

function toneStyle(tone: RowItem['tone']): Record<string, string> | undefined {
  if (!tone || tone === 'default' || tone === 'dim') return undefined;
  return { color: TONE_COLORS[tone] ?? 'var(--text)' };
}
</script>

<template>
  <div class="rows">
    <div v-for="item in items" :key="item.label" class="row">
      <span>{{ item.label }}</span>
      <b :class="{ dim: item.tone === 'dim' }" :style="toneStyle(item.tone)">{{ item.value }}</b>
    </div>
  </div>
</template>
