<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AppIconSprite from './components/base/AppIconSprite.vue';
import BaseToast from './components/base/BaseToast.vue';
import AppShell from './layouts/AppShell.vue';

const route = useRoute();
/** 公开页面（登录）不渲染应用壳层，直接铺满视口 */
const isPublicPage = computed(() => Boolean(route.meta.public));
</script>

<template>
  <AppIconSprite />
  <RouterView v-if="isPublicPage" />
  <AppShell v-else />
  <BaseToast />
</template>
