<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

/**
 * 移动端页面分区快捷导航（仅 ≤ 950px 显示）：
 * 长页面（设置 / 车辆 / 充电）顶部吸顶一排可横滑的胶囊，点击平滑定位到对应卡片，
 * 滚动时按当前可见分区高亮；桌面端不渲染可见样式，不影响原布局。
 */
const props = defineProps<{
  items: ReadonlyArray<{ id: string; label: string }>;
}>();

const active = ref<string>(props.items[0]?.id ?? '');
const navEl = ref<HTMLElement | null>(null);
let ticking = false;

function jump(id: string): void {
  active.value = id;
  const target = document.getElementById(id);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function syncActive(): void {
  ticking = false;
  let current = props.items[0]?.id ?? '';
  for (const item of props.items) {
    const el = document.getElementById(item.id);
    if (!el) continue;
    if (el.getBoundingClientRect().top <= 132) current = item.id;
  }
  if (current && current !== active.value) active.value = current;
}

function onScroll(): void {
  if (ticking) return;
  ticking = true;
  window.requestAnimationFrame(syncActive);
}

// 当前分区变化时，把对应胶囊滚动到可视区域（仅横向滚动，不影响页面纵向位置）
watch(active, async (id) => {
  await nextTick();
  const nav = navEl.value;
  const chip = nav?.querySelector<HTMLElement>(`[data-id="${id}"]`);
  if (!nav || !chip) return;
  const left = chip.offsetLeft;
  const right = left + chip.offsetWidth;
  const viewLeft = nav.scrollLeft;
  const viewRight = viewLeft + nav.clientWidth;
  if (left < viewLeft + 8 || right > viewRight - 8) {
    const target = Math.max(0, left - (nav.clientWidth - chip.offsetWidth) / 2);
    nav.scrollTo({ left: target, behavior: 'smooth' });
  }
});

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true });
  syncActive();
});

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
});
</script>

<template>
  <nav ref="navEl" class="anchor-nav" aria-label="页面分区快捷导航">
    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      class="anchor-chip"
      :class="{ on: active === item.id }"
      :data-id="item.id"
      :aria-current="active === item.id ? 'true' : undefined"
      @click="jump(item.id)"
    >
      {{ item.label }}
    </button>
  </nav>
</template>

<style scoped>
.anchor-nav {
  display: none;
}
@media (max-width: 950px) {
  .anchor-nav {
    display: flex;
    align-items: center;
    gap: 8px;
    position: sticky;
    top: var(--topbar-h, 56px);
    z-index: 22;
    margin: 0 -16px 14px;
    padding: 8px 16px 10px;
    overflow-x: auto;
    scrollbar-width: none;
    background: color-mix(in srgb, var(--bg) 92%, transparent);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
  }
  .anchor-nav::-webkit-scrollbar {
    display: none;
  }
  .anchor-chip {
    flex: 0 0 auto;
    height: 36px;
    padding: 0 14px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: var(--surface);
    color: var(--text-2);
    font-size: 12.5px;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background 0.18s var(--ease),
      color 0.18s var(--ease),
      border-color 0.18s var(--ease);
  }
  .anchor-chip.on {
    background: var(--text);
    border-color: var(--text);
    color: var(--bg-elev);
    font-weight: 650;
  }
}
</style>
