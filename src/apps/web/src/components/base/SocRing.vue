<script setup lang="ts">
import { computed, useId } from 'vue';

const props = defineProps<{ percent: number }>();

const gradientId = useId();
const RADIUS = 72;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const clamped = computed(() => Math.max(0, Math.min(100, props.percent)));
const dashOffset = computed(() => CIRCUMFERENCE * (1 - clamped.value / 100));
</script>

<template>
  <div class="ring">
    <svg viewBox="0 0 164 164" aria-hidden="true">
      <defs>
        <linearGradient :id="gradientId" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FF5A5F" />
          <stop offset="55%" stop-color="#E82127" />
          <stop offset="100%" stop-color="#B31419" />
        </linearGradient>
      </defs>
      <circle
        cx="82"
        cy="82"
        :r="RADIUS"
        fill="none"
        style="stroke: var(--inset-2)"
        stroke-width="7"
      />
      <circle
        class="ring-arc"
        cx="82"
        cy="82"
        :r="RADIUS"
        fill="none"
        :stroke="`url(#${gradientId})`"
        stroke-width="7"
        stroke-linecap="round"
        :stroke-dasharray="CIRCUMFERENCE"
        :stroke-dashoffset="dashOffset"
      />
    </svg>
    <div class="ring-center">
      <div>
        <b>{{ Math.round(clamped) }}<span>%</span></b>
        <small>SOC</small>
      </div>
    </div>
  </div>
</template>
