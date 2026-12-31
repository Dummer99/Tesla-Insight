<script setup lang="ts">
import AppIcon from './AppIcon.vue';

withDefaults(
  defineProps<{
    active?: boolean;
    isStatic?: boolean;
    icon?: string;
  }>(),
  { active: false, isStatic: false, icon: undefined },
);

defineEmits<{ (event: 'click'): void }>();
</script>

<template>
  <component
    :is="isStatic ? 'span' : 'button'"
    :type="isStatic ? undefined : 'button'"
    class="chip"
    :class="{ on: active, static: isStatic }"
    @click="!isStatic && $emit('click')"
  >
    <AppIcon v-if="icon" :name="icon" :size="14" />
    <slot />
  </component>
</template>
