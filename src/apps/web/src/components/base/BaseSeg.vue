<script setup lang="ts">
defineProps<{
  modelValue: string;
  options: ReadonlyArray<{ value: string; label: string }>;
}>();

defineEmits<{ (event: 'update:modelValue', value: string): void }>();
</script>

<template>
  <div class="seg" role="group">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :class="{ on: modelValue === option.value }"
      :aria-pressed="modelValue === option.value"
      @click="$emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
