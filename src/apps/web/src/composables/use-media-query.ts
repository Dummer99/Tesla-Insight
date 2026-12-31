import { onBeforeUnmount, ref, type Ref } from 'vue';

/** 响应式媒体查询（用于移动端/桌面端分支逻辑） */
export function useMediaQuery(query: string): Ref<boolean> {
  const matches = ref(false);
  if (typeof window === 'undefined' || !window.matchMedia) return matches;

  const mediaQuery = window.matchMedia(query);
  matches.value = mediaQuery.matches;
  const listener = (event: MediaQueryListEvent): void => {
    matches.value = event.matches;
  };
  mediaQuery.addEventListener('change', listener);
  onBeforeUnmount(() => mediaQuery.removeEventListener('change', listener));
  return matches;
}
