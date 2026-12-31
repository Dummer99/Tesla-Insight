<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../components/base/AppIcon.vue';
import { useAppStore } from '../stores/app.store';
import { useAuthStore } from '../stores/auth.store';
import { useSwipeTabs } from '../composables/use-swipe-tabs';
import { formatNumber } from '../utils/format';
import { formatClock, formatRelativeFromNow } from '../utils/time';
import { distanceUnitLabel, toDisplayDistance } from '../utils/units';

const appStore = useAppStore();
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const scroller = ref<HTMLDivElement | null>(null);

interface NavItem {
  key: string;
  label: string;
  icon: string;
  path: string;
}

const dataNav: NavItem[] = [
  { key: 'overview', label: '总览', icon: 'grid', path: '/overview' },
  { key: 'drives', label: '行程', icon: 'route', path: '/drives' },
  { key: 'charging', label: '充电', icon: 'bolt', path: '/charging' },
  { key: 'battery', label: '电池', icon: 'battery', path: '/battery' },
  { key: 'stats', label: '统计', icon: 'stats', path: '/stats' },
];
const systemNav: NavItem[] = [
  { key: 'vehicle', label: '车辆', icon: 'car', path: '/vehicle' },
  { key: 'settings', label: '设置', icon: 'settings', path: '/settings' },
];
const tabs: NavItem[] = dataNav;

const activeNav = computed(() => String(route.meta.nav ?? 'overview'));
const showBack = computed(() => activeNav.value === 'vehicle' || activeNav.value === 'settings');

const car = computed(() => appStore.currentCar);
const carBadge = computed(() => {
  const model = car.value?.model;
  return model ? `M${model}` : 'EV';
});
const carTitle = computed(() => {
  const current = car.value;
  if (!current) return '未连接车辆';
  if (current.name) return current.name;
  if (current.model) return `Model ${current.model}`;
  return '我的 Tesla';
});
const carSubtitle = computed(() => {
  const current = car.value;
  if (!current) return '等待 TeslaMate 数据';
  const parts: string[] = [];
  if (current.marketingName) parts.push(current.marketingName);
  if (current.odometerKm !== null) {
    const value = toDisplayDistance(current.odometerKm, appStore.distanceUnit);
    parts.push(`${formatNumber(Math.round(value))} ${distanceUnitLabel(appStore.distanceUnit)}`);
  }
  return parts.join(' · ') || `VIN ${current.vinMasked}`;
});

const syncSourceIso = computed(() => appStore.lastSyncedAt ?? car.value?.dataEndDate ?? null);
const syncLongText = computed(() => {
  if (appStore.syncBusy) return '同步中…';
  if (!syncSourceIso.value) return '暂无同步记录';
  return `已同步 · ${formatRelativeFromNow(syncSourceIso.value)}`;
});
const syncShortText = computed(() => {
  if (appStore.syncBusy) return '…';
  if (!syncSourceIso.value) return '--:--';
  return formatClock(syncSourceIso.value);
});

function resetScroll(): void {
  if (scroller.value) scroller.value.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function navigate(path: string): void {
  if (route.path !== path) void router.push(path);
}

/** 底部页签点击：已在当前页签则回到顶部；在详情子页则回到页签根路径 */
function onTabClick(item: NavItem): void {
  if (route.path === item.path) {
    resetScroll();
    return;
  }
  void router.push(item.path);
}

function goBack(): void {
  void router.push('/overview');
}

async function handleLogout(): Promise<void> {
  await auth.logout();
  await router.replace('/login');
}

/** 顶栏一键切换深色 / 高级白（若当前为跟随系统，则切到与当前相反的显式主题） */
function toggleTheme(): void {
  appStore.setTheme(appStore.resolvedTheme === 'dark' ? 'light' : 'dark');
}

// 仅在同一层级路由之间切换（换页签 / 进出车辆·设置）时回到顶部；
// 列表 ↔ 详情（/drives ↔ /drives/13）共用同一页签组件，保留列表滚动位置，关闭详情后不跳动
watch(
  () => route.meta.nav,
  (_to, from) => {
    if (from !== undefined) resetScroll();
  },
);

// ---------- 移动端手势切换页签（仅 5 个一级页签路由启用；键盘弹出/弹层打开时禁用） ----------
const TAB_PATHS = tabs.map((item) => item.path);
const tabIndex = computed(() => TAB_PATHS.indexOf(route.path));

useSwipeTabs({
  isEnabled: () => tabIndex.value >= 0 && !keyboardOpen.value,
  onSwipe: (direction) => {
    const offset = direction === 'next' ? 1 : -1;
    const target = tabs[tabIndex.value + offset];
    if (!target) return;
    void router.push(target.path);
  },
});

// ---------- 键盘弹出检测（移动端软键盘弹出时隐藏底部导航，避免错位/遮挡输入） ----------
const keyboardOpen = ref(false);
let editingField = false;
let focusOutTimer: ReturnType<typeof setTimeout> | null = null;

function updateKeyboardState(): void {
  if (typeof window === 'undefined') return;
  if (!window.matchMedia('(max-width: 950px)').matches) {
    keyboardOpen.value = false;
    return;
  }
  const viewport = window.visualViewport;
  const hidden = viewport ? window.innerHeight - viewport.height : 0;
  keyboardOpen.value = hidden > 140 || (editingField && hidden > 60);
}

function onFocusIn(event: FocusEvent): void {
  const target = event.target;
  editingField =
    target instanceof HTMLElement &&
    (target.matches('input, textarea, select') || target.isContentEditable);
  if (focusOutTimer) {
    clearTimeout(focusOutTimer);
    focusOutTimer = null;
  }
  updateKeyboardState();
}

function onFocusOut(): void {
  editingField = false;
  if (focusOutTimer) clearTimeout(focusOutTimer);
  focusOutTimer = setTimeout(() => {
    focusOutTimer = null;
    updateKeyboardState();
  }, 120);
}

onMounted(() => {
  window.visualViewport?.addEventListener('resize', updateKeyboardState);
  window.visualViewport?.addEventListener('scroll', updateKeyboardState);
  window.addEventListener('resize', updateKeyboardState);
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('focusout', onFocusOut);
  updateKeyboardState();
});

onBeforeUnmount(() => {
  window.visualViewport?.removeEventListener('resize', updateKeyboardState);
  window.visualViewport?.removeEventListener('scroll', updateKeyboardState);
  window.removeEventListener('resize', updateKeyboardState);
  document.removeEventListener('focusin', onFocusIn);
  document.removeEventListener('focusout', onFocusOut);
  if (focusOutTimer) clearTimeout(focusOutTimer);
});
</script>

<template>
  <div class="app" :class="{ 'kb-open': keyboardOpen }">
    <a class="skip-link" href="#main-content">跳到主要内容</a>
    <aside class="sidebar">
      <div class="brand">
        <span class="brand-mark">
          <svg viewBox="0 0 24 24">
            <path d="M2.6 5.4 12 2l9.4 3.4-.9 2.9L12 5.2 3.5 8.3 2.6 5.4z" />
            <path d="M9.5 7.3h5L13.2 21.5h-2.4L9.5 7.3z" />
          </svg>
        </span>
        <div class="brand-text">
          <div class="brand-name">TESLA<em>INSIGHT</em></div>
          <div class="brand-sub">个人车主数据中心</div>
        </div>
      </div>

      <button class="side-car" type="button" title="车辆" @click="navigate('/vehicle')">
        <span class="car-badge">{{ carBadge }}</span>
        <span class="side-car-info">
          <b>{{ carTitle }}</b>
          <span>{{ carSubtitle }}</span>
        </span>
      </button>

      <div class="nav-label">数据</div>
      <nav class="nav" aria-label="主导航">
        <button
          v-for="item in dataNav"
          :key="item.key"
          type="button"
          class="nav-item"
          :class="{ on: activeNav === item.key }"
          :title="item.label"
          :aria-current="activeNav === item.key ? 'page' : undefined"
          @click="navigate(item.path)"
        >
          <AppIcon :name="item.icon" />
          <span>{{ item.label }}</span>
        </button>
      </nav>

      <div class="nav-label">系统</div>
      <nav class="nav" aria-label="系统导航">
        <button
          v-for="item in systemNav"
          :key="item.key"
          type="button"
          class="nav-item"
          :class="{ on: activeNav === item.key }"
          :title="item.label"
          :aria-current="activeNav === item.key ? 'page' : undefined"
          @click="navigate(item.path)"
        >
          <AppIcon :name="item.icon" />
          <span>{{ item.label }}</span>
        </button>
      </nav>

      <div class="side-foot">
        <div class="side-status">
          <i class="pulse-dot" />
          {{ appStore.carsError ? '数据源连接异常' : 'TeslaMate 已连接' }}
        </div>
        <p v-if="auth.enabled" class="side-account">
          账号 <b>{{ auth.username ?? '—' }}</b> · 单账号登录
        </p>
        <p>
          <b>{{ car ? formatNumber(car.positionCount) : '—' }}</b> 条采样 ·
          <b>{{ car ? car.driveCount : '—' }}</b> 段行程<br />
          更新于 {{ syncShortText }}
        </p>
      </div>
    </aside>

    <main id="main-content" tabindex="-1" class="content" :class="{ 'show-back': showBack }">
      <header class="topbar">
        <button class="back-btn" type="button" aria-label="返回" @click="goBack">
          <AppIcon name="arrow-l" />
        </button>
        <div class="topbar-brand">
          <span class="brand-mark">
            <svg viewBox="0 0 24 24">
              <path d="M2.6 5.4 12 2l9.4 3.4-.9 2.9L12 5.2 3.5 8.3 2.6 5.4z" />
              <path d="M9.5 7.3h5L13.2 21.5h-2.4L9.5 7.3z" />
            </svg>
          </span>
          <span class="brand-name">TESLA<em>INSIGHT</em></span>
        </div>
        <div class="topbar-title">
          <h1>{{ appStore.pageTitle }}</h1>
          <p class="topbar-sub">{{ appStore.pageSubtitle }}</p>
        </div>
        <div class="topbar-actions">
          <button
            class="sync-chip"
            :class="{ busy: appStore.syncBusy }"
            type="button"
            aria-live="polite"
            title="立即同步（重新读取数据）"
            @click="appStore.triggerSync()"
          >
            <i />
            <span class="sync-long">{{ syncLongText }}</span>
            <span class="sync-short">{{ syncShortText }}</span>
          </button>
          <button
            class="icon-btn theme-toggle"
            type="button"
            :aria-label="appStore.resolvedTheme === 'dark' ? '切换到浅色模式' : '切换到深色模式'"
            :title="
              appStore.resolvedTheme === 'dark' ? '切换到高级白（浅色）' : '切换到曜石黑（深色）'
            "
            @click="toggleTheme"
          >
            <AppIcon :name="appStore.resolvedTheme === 'dark' ? 'sun' : 'moon'" />
          </button>
          <button
            v-if="auth.enabled"
            class="icon-btn"
            type="button"
            aria-label="退出登录"
            :title="`退出登录${auth.username ? `（${auth.username}）` : ''}`"
            @click="handleLogout"
          >
            <AppIcon name="lock" />
          </button>
          <button
            class="icon-btn mobile-only"
            type="button"
            aria-label="设置"
            title="设置"
            @click="navigate('/settings')"
          >
            <AppIcon name="settings" />
          </button>
        </div>
      </header>

      <div ref="scroller" class="scroller">
        <div class="scroller-inner">
          <RouterView v-slot="{ Component }">
            <Transition name="page" mode="out-in">
              <KeepAlive :max="8">
                <component :is="Component" :key="String(route.meta.nav ?? route.path)" />
              </KeepAlive>
            </Transition>
          </RouterView>
        </div>
      </div>

      <nav class="tabbar" role="tablist" aria-label="底部导航">
        <button
          v-for="item in tabs"
          :key="item.key"
          type="button"
          class="tab"
          :class="{ on: activeNav === item.key }"
          role="tab"
          :aria-selected="activeNav === item.key"
          :aria-current="activeNav === item.key ? 'page' : undefined"
          :data-tab="item.key"
          @click="onTabClick(item)"
        >
          <AppIcon :name="item.icon" />
          <span class="tab-label">{{ item.label }}</span>
        </button>
      </nav>
    </main>
  </div>
</template>
