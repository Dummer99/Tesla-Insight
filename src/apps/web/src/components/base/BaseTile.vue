<script setup lang="ts">
defineProps<{
  label: string;
  value: string;
  unit?: string;
  sub?: string;
}>();
</script>

<template>
  <div class="card tile">
    <div class="lbl">{{ label }}</div>
    <div class="num">
      {{ value }}<span v-if="unit">{{ unit }}</span>
    </div>
    <div v-if="sub" class="sub">{{ sub }}</div>
  </div>
</template>
