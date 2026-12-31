<script setup lang="ts">
import { useToast } from '../../composables/use-toast';
import AppIcon from './AppIcon.vue';

const { state } = useToast();
</script>

<template>
  <div class="toast" :class="{ on: state.visible }" role="status" aria-live="polite">
    <AppIcon name="check" />
    <span>{{ state.message }}</span>
  </div>
</template>
