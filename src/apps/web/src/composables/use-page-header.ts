import { watchEffect } from 'vue';
import { useAppStore } from '../stores/app.store';

/** 页面声明自身标题与副标题：PC 端渲染于顶栏，移动端渲染于页头（m-head） */
export function usePageHeader(getter: () => { title: string; subtitle: string }): void {
  const appStore = useAppStore();
  watchEffect(() => {
    const { title, subtitle } = getter();
    appStore.setPageHeader(title, subtitle);
    document.title = `${title} · Tesla Insight`;
  });
}
