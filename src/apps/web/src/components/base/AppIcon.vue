<script setup lang="ts">
withDefaults(defineProps<{ name: string; size?: number }>(), { size: undefined });
</script>

<template>
  <svg
    class="ic"
    :style="size ? { width: `${size}px`, height: `${size}px` } : undefined"
    aria-hidden="true"
  >
    <use :href="`#i-${name}`" />
  </svg>
</template>
