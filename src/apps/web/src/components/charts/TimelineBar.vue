<script setup lang="ts">
import { computed } from 'vue';
import type { StatusTimelineSegment } from '@tesla-insight/shared';

const props = defineProps<{ segments: ReadonlyArray<StatusTimelineSegment> }>();

const CLASS_MAP: Record<StatusTimelineSegment['kind'], string> = {
  drive: 'tl-drive',
  charge: 'tl-charge',
  online: 'tl-1',
  asleep: 'tl-2',
  offline: 'tl-2',
};

const items = computed(() =>
  props.segments.map((segment) => ({
    kind: segment.kind,
    cls: CLASS_MAP[segment.kind],
    flex: Math.max(1, segment.endMinute - segment.startMinute),
    title: `${segment.kind} ${segment.startMinute}–${segment.endMinute} 分钟`,
  })),
);
</script>

<template>
  <div>
    <div class="tl" aria-hidden="true">
      <div
        v-for="(item, index) in items"
        :key="index"
        :class="item.cls"
        :style="{ flex: item.flex }"
      />
    </div>
    <div class="tl-hours">
      <span>00</span><span>06</span><span>12</span><span>18</span><span>24</span>
    </div>
  </div>
</template>
