<script setup lang="ts">
import { onBeforeUnmount, reactive, watch } from 'vue';
import BaseButton from './BaseButton.vue';
import BaseSeg from './BaseSeg.vue';
import type { SheetField } from './base.types';

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    desc?: string;
    fields?: ReadonlyArray<SheetField>;
    okText?: string;
    cancelText?: string;
    danger?: boolean;
  }>(),
  {
    desc: '',
    fields: () => [],
    okText: '确认',
    cancelText: '取消',
    danger: false,
  },
);

const emit = defineEmits<{
  (event: 'update:open', value: boolean): void;
  (event: 'confirm', values: Record<string, string>): void;
}>();

const values = reactive<Record<string, string>>({});

watch(
  () => props.open,
  (open) => {
    if (open) {
      for (const field of props.fields) values[field.id] = field.value;
    }
  },
  { immediate: true },
);

function close(): void {
  emit('update:open', false);
}

function confirm(): void {
  emit('confirm', { ...values });
  close();
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') close();
}

watch(
  () => props.open,
  (open) => {
    if (typeof window === 'undefined') return;
    if (open) window.addEventListener('keydown', onKeydown);
    else window.removeEventListener('keydown', onKeydown);
  },
);

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown);
});
</script>

<template>
  <div
    class="sheet-wrap"
    :class="{ on: open }"
    :aria-hidden="open ? 'false' : 'true'"
    @click.self="close"
  >
    <div class="sheet" role="dialog" aria-modal="true" :aria-label="title">
      <h4>{{ title }}</h4>
      <p v-if="desc">{{ desc }}</p>
      <div v-if="fields.length" class="fields">
        <div v-for="field in fields" :key="field.id" class="field">
          <label :for="field.options ? undefined : `sheet-${field.id}`">{{ field.label }}</label>
          <BaseSeg
            v-if="field.options"
            :model-value="values[field.id] ?? ''"
            :options="field.options"
            @update:model-value="(value) => (values[field.id] = value)"
          />
          <input
            v-else
            :id="`sheet-${field.id}`"
            v-model="values[field.id]"
            :inputmode="field.inputmode ?? 'decimal'"
            :placeholder="field.placeholder"
            :aria-label="field.label"
          />
        </div>
      </div>
      <div class="sheet-actions">
        <BaseButton variant="ghost" @click="close">{{ cancelText }}</BaseButton>
        <BaseButton :variant="danger ? 'danger' : 'primary'" @click="confirm">{{
          okText
        }}</BaseButton>
      </div>
    </div>
  </div>
</template>
