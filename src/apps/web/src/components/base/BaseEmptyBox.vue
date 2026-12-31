<script setup lang="ts">
defineProps<{ title?: string }>();
</script>

<template>
  <div class="empty-box">
    <b v-if="title">{{ title }}</b>
    <slot />
  </div>
</template>
