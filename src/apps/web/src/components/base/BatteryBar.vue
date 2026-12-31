<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{ percent: number }>();
const width = computed(() => `${Math.max(0, Math.min(100, props.percent))}%`);
</script>

<template>
  <div class="battery-bar">
    <i :style="{ width }" />
  </div>
</template>
