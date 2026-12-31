import { createPinia } from 'pinia';
import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import { useAppStore } from './stores/app.store';
import { useAuthStore } from './stores/auth.store';
import './styles/tokens.css';
import './styles/base.css';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
app.use(router);

// 挂载前应用主题，避免首屏闪烁
useAppStore(pinia).applyInitialTheme();

// 会话过期（任意 API 返回 401 UNAUTHORIZED）时跳转登录页
window.addEventListener('ti:unauthorized', () => {
  useAuthStore(pinia).markUnauthenticated();
  const current = router.currentRoute.value;
  if (current.path !== '/login') {
    void router.replace({
      path: '/login',
      query: current.fullPath !== '/' ? { redirect: current.fullPath } : {},
    });
  }
});

void router.isReady().then(() => app.mount('#app'));

// PWA：仅生产构建注册 Service Worker（应用壳离线缓存；开发模式不注册，避免缓存热更新资源）
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js');
  });
}
