<script setup lang="ts">
// 页面级骨架屏（对应原型 skeleton 状态）
</script>

<template>
  <div class="sk-grid" aria-hidden="true">
    <div class="sk" style="grid-column: span 12; height: 46px; border-radius: 16px" />
    <div class="sk sk-h" style="grid-column: span 8" />
    <div class="sk sk-h" style="grid-column: span 4" />
    <div v-for="index in 4" :key="index" class="sk sk-s" style="grid-column: span 3" />
    <div class="sk sk-m" style="grid-column: span 8" />
    <div class="sk sk-m" style="grid-column: span 4" />
    <div class="sk sk-m" style="grid-column: span 7" />
    <div class="sk sk-m" style="grid-column: span 5" />
  </div>
</template>
