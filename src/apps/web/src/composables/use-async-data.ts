import { ref, type Ref } from 'vue';
import { ApiClientError } from '../api/http';

export interface AsyncDataState<T> {
  data: Ref<T | null>;
  loading: Ref<boolean>;
  error: Ref<string | null>;
  run: () => Promise<void>;
}

function toErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return '请求失败，请稍后重试';
}

/** 统一的数据加载状态机：loading / error / data，自动丢弃过期响应 */
export function useAsyncData<T>(loader: () => Promise<T>): AsyncDataState<T> {
  const data = ref<T | null>(null) as Ref<T | null>;
  const loading = ref(false);
  const error = ref<string | null>(null);
  let sequence = 0;

  async function run(): Promise<void> {
    const current = ++sequence;
    loading.value = true;
    error.value = null;
    try {
      const result = await loader();
      if (current === sequence) data.value = result; // 仅接受最新请求的结果
    } catch (caught) {
      if (current === sequence) error.value = toErrorMessage(caught);
    } finally {
      if (current === sequence) loading.value = false;
    }
  }

  return { data, loading, error, run };
}
