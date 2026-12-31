import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue';

/**
 * 可见性感知的定时轮询（规范 §5.8）：页面在前台时按 intervalMs 执行，隐藏时停止，重新可见立即补一次。
 * 用于车况 30s、充电中 60s 的刷新；实际请求仍走服务端缓存（TTL 与轮询周期匹配）。
 * 适配 KeepAlive 页签缓存：离开页签（deactivated）暂停计时，回到页签（activated）立即补一次并恢复。
 */
export function usePolling(task: () => void | Promise<void>, intervalMs: number): void {
  let timer: ReturnType<typeof setInterval> | null = null;
  let deactivated = false;
  let firstActivation = true;

  const tick = (): void => {
    if (deactivated) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    void task();
  };

  const start = (): void => {
    if (deactivated) return;
    if (timer === null) timer = setInterval(tick, intervalMs);
  };

  const stop = (): void => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  const onVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      stop();
    } else {
      tick();
      start();
    }
  };

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibilityChange);
    start();
  });

  onActivated(() => {
    deactivated = false;
    // 首次挂载时 onMounted 已启动，不重复请求；从其它页签返回时立即补一次数据并恢复计时
    if (!firstActivation) {
      tick();
      start();
    }
    firstActivation = false;
  });

  onDeactivated(() => {
    deactivated = true;
    stop();
  });

  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    stop();
  });
}
