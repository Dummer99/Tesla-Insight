import { onBeforeUnmount, onMounted } from 'vue';

/**
 * 移动端左右滑动切换底部页签（总览 / 行程 / 充电 / 电池 / 统计）。
 * 设计原则（避免误触与组件冲突）：
 * - 只监听被动 touch 事件，不调用 preventDefault，纵向滚动始终由浏览器原生处理；
 * - 水平位移需 >= 56px、横向位移 >= 纵向位移 × 1.6、单次手势 <= 800ms；
 * - 起点落在横向滚动容器、分段控件、图表、地图、弹层、输入框内时直接忽略；
 * - 通过 isEnabled 仅在 5 个一级页签路由且非键盘弹出态启用。
 */

export const SWIPE_MIN_DISTANCE_PX = 56;
export const SWIPE_MAX_DURATION_MS = 800;
export const SWIPE_AXIS_RATIO = 1.6;
/** 屏幕左右边缘保留区：避免与 iOS Safari 边缘返回手势冲突 */
export const SWIPE_EDGE_GUARD_PX = 20;

export interface SwipePoint {
  x: number;
  y: number;
  t: number;
}

export type SwipeDirection = 'prev' | 'next';

/** 纯函数：根据手势起止点判断是否为有效水平滑动（左滑 next / 右滑 prev） */
export function detectSwipeDirection(start: SwipePoint, end: SwipePoint): SwipeDirection | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dt = end.t - start.t;
  if (dt < 0 || dt > SWIPE_MAX_DURATION_MS) return null;
  if (Math.abs(dx) < SWIPE_MIN_DISTANCE_PX) return null;
  if (Math.abs(dx) < Math.abs(dy) * SWIPE_AXIS_RATIO) return null;
  return dx < 0 ? 'next' : 'prev';
}

/** 起点位于这些区域时不触发页签切换（交还给页面内组件：横向滚动、图表拖拽、地图平移、弹层、输入） */
const IGNORE_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '.tabbar',
  '.anchor-nav',
  '.seg-inline',
  '.seg',
  '.sheet-wrap',
  '.detail-card',
  '.chart',
  '.track-map',
  '.heatmap-map',
  '.amap-container',
  'svg',
  'canvas',
  '[data-swipe-ignore]',
].join(',');

export function isSwipeIgnoredTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
  if (target.closest(IGNORE_SELECTOR)) return true;
  // 任意可横向滚动祖先（scrollWidth > clientWidth）优先保证容器内滑动
  let node: Element | null = target;
  while (node && node !== document.body) {
    const style = window.getComputedStyle(node);
    if (
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      node.scrollWidth > node.clientWidth + 4
    ) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

function hasOpenOverlay(): boolean {
  return Boolean(document.querySelector('.sheet-wrap.on, .detail-card.open'));
}

export interface UseSwipeTabsOptions {
  /** 当前是否允许滑动切换（移动端 + 一级页签路由 + 非键盘态） */
  isEnabled: () => boolean;
  /** 触发切换时回调（next = 左滑 → 下一页签，prev = 右滑 → 上一页签） */
  onSwipe: (direction: SwipeDirection) => void;
}

export function useSwipeTabs(options: UseSwipeTabsOptions): void {
  let start: SwipePoint | null = null;
  let tracking = false;

  function reset(): void {
    start = null;
    tracking = false;
  }

  function onTouchStart(event: TouchEvent): void {
    reset();
    if (!options.isEnabled() || event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (!touch) return;
    if (
      touch.clientX <= SWIPE_EDGE_GUARD_PX ||
      touch.clientX >= window.innerWidth - SWIPE_EDGE_GUARD_PX
    ) {
      return;
    }
    if (hasOpenOverlay() || isSwipeIgnoredTarget(event.target)) return;
    start = { x: touch.clientX, y: touch.clientY, t: Date.now() };
    tracking = true;
  }

  function onTouchMove(event: TouchEvent): void {
    if (!tracking) return;
    // 多指（缩放/双指）直接取消本次手势
    if (event.touches.length !== 1) reset();
  }

  function onTouchEnd(event: TouchEvent): void {
    if (!tracking || !start) {
      reset();
      return;
    }
    const touch = event.changedTouches[0];
    const begin = start;
    reset();
    if (!touch || !options.isEnabled() || hasOpenOverlay()) return;
    const direction = detectSwipeDirection(begin, {
      x: touch.clientX,
      y: touch.clientY,
      t: Date.now(),
    });
    if (direction) options.onSwipe(direction);
  }

  onMounted(() => {
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', reset, { passive: true });
  });

  onBeforeUnmount(() => {
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('touchcancel', reset);
  });
}
