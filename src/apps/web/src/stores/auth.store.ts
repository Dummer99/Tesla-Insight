import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getAuthStatus, login as loginRequest, logout as logoutRequest } from '../api/auth.api';

/**
 * 单账号登录状态（ADR-0012）。
 * 会话保存在 httpOnly Cookie（同源 Web）；原生客户端可用登录响应中的 token 走 Bearer。
 */
export const useAuthStore = defineStore('auth', () => {
  const enabled = ref(false);
  const authenticated = ref(false);
  const username = ref<string | null>(null);
  const loaded = ref(false);
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function ensureStatus(force = false): Promise<void> {
    if (loaded.value && !force) return;
    loading.value = true;
    try {
      const status = await getAuthStatus();
      enabled.value = status.enabled;
      authenticated.value = status.authenticated;
      username.value = status.username;
      error.value = null;
    } catch (caught) {
      // 状态接口不可达时按未登录处理（fail-closed，避免绕过登录）
      enabled.value = true;
      authenticated.value = false;
      username.value = null;
      error.value = caught instanceof Error ? caught.message : '无法连接服务端';
    } finally {
      loaded.value = true;
      loading.value = false;
    }
  }

  async function login(usernameInput: string, password: string): Promise<boolean> {
    if (loading.value) return false;
    loading.value = true;
    error.value = null;
    try {
      const result = await loginRequest({ username: usernameInput, password });
      enabled.value = true;
      authenticated.value = true;
      username.value = result.username;
      return true;
    } catch (caught) {
      error.value = caught instanceof Error ? caught.message : '登录失败';
      return false;
    } finally {
      loading.value = false;
    }
  }

  async function logout(): Promise<void> {
    try {
      await logoutRequest();
    } catch {
      // 网络失败也清理本地会话状态，由服务端会话过期兜底
    }
    authenticated.value = false;
    username.value = null;
  }

  function markUnauthenticated(): void {
    authenticated.value = false;
    username.value = null;
  }

  return {
    enabled,
    authenticated,
    username,
    loaded,
    loading,
    error,
    ensureStatus,
    login,
    logout,
    markUnauthenticated,
  };
});
