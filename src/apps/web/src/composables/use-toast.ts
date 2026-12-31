import { reactive } from 'vue';

interface ToastState {
  visible: boolean;
  message: string;
}

const state = reactive<ToastState>({ visible: false, message: '' });
let timer: ReturnType<typeof setTimeout> | null = null;

export function useToast(): { state: ToastState; show: (message: string) => void } {
  function show(message: string): void {
    state.message = message;
    state.visible = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      state.visible = false;
    }, 2600);
  }
  return { state, show };
}
