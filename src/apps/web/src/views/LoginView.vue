<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import BaseButton from '../components/base/BaseButton.vue';
import { useAuthStore } from '../stores/auth.store';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const username = ref('');
const password = ref('');
const submitting = ref(false);

const errorText = computed(() => auth.error);

function safeRedirect(): string {
  const raw = route.query.redirect;
  const value = typeof raw === 'string' ? raw : '';
  return value.startsWith('/') && !value.startsWith('//') ? value : '/overview';
}

async function submit(): Promise<void> {
  if (submitting.value) return;
  if (!username.value.trim() || !password.value) {
    auth.error = '请输入用户名与密码';
    return;
  }
  submitting.value = true;
  try {
    const ok = await auth.login(username.value.trim(), password.value);
    if (ok) await router.replace(safeRedirect());
  } finally {
    submitting.value = false;
  }
}

onMounted(() => {
  void auth.ensureStatus();
});
</script>

<template>
  <div class="login-page">
    <div class="login-glow" aria-hidden="true" />
    <div class="login-card">
      <div class="login-brand">
        <span class="login-mark">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2.6 5.4 12 2l9.4 3.4-.9 2.9L12 5.2 3.5 8.3 2.6 5.4z" />
            <path d="M9.5 7.3h5L13.2 21.5h-2.4L9.5 7.3z" />
          </svg>
        </span>
        <span class="login-name">TESLA<em>INSIGHT</em></span>
      </div>

      <h1>登录</h1>

      <form class="login-form" @submit.prevent="submit">
        <label class="sr-only" for="login-username">用户名</label>
        <input
          id="login-username"
          v-model="username"
          type="text"
          autocomplete="username"
          inputmode="text"
          placeholder="用户名"
          :disabled="submitting"
        />
        <label class="sr-only" for="login-password">密码</label>
        <input
          id="login-password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          placeholder="密码"
          :disabled="submitting"
        />
        <p v-if="errorText" class="login-error" role="alert">{{ errorText }}</p>
        <BaseButton variant="primary" :disabled="submitting" @click="submit">
          {{ submitting ? '登录中…' : '登录' }}
        </BaseButton>
      </form>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  position: relative;
  min-height: 100vh;
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--bg);
  overflow: hidden;
}
.login-glow {
  position: absolute;
  width: 720px;
  height: 720px;
  top: -300px;
  right: -220px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--accent-soft), transparent 64%);
  pointer-events: none;
}
.login-card {
  position: relative;
  width: min(392px, 100%);
  padding: 38px 34px 34px;
  border-radius: 26px;
  border: 1px solid var(--line);
  background: var(--surface);
  box-shadow: var(--shadow-card);
}
.login-brand {
  display: flex;
  align-items: center;
  gap: 11px;
  margin-bottom: 36px;
}
.login-mark {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: #f4f4f6;
  color: #e82127;
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.28),
    0 1px 0 rgba(255, 255, 255, 0.65) inset;
  flex: 0 0 38px;
}
.login-mark svg {
  width: 19px;
  height: 19px;
  fill: currentColor;
}
.login-name {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: var(--text);
}
.login-name em {
  font-style: normal;
  font-weight: 400;
  opacity: 0.45;
  margin-left: 4px;
}
.login-card h1 {
  margin: 0 0 24px;
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.1;
}
.login-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.login-form input {
  width: 100%;
  height: 50px;
  padding: 0 16px;
  border-radius: 14px;
  border: 1px solid transparent;
  background: var(--inset);
  color: var(--text);
  font: inherit;
  font-size: 14px;
  transition:
    border-color 0.18s var(--ease),
    background 0.18s var(--ease);
}
.login-form input::placeholder {
  color: var(--text-3);
}
.login-form input:focus {
  outline: none;
  border-color: var(--accent-line);
  background: var(--surface-2);
}
.login-form .btn {
  height: 50px;
  margin-top: 6px;
  border-radius: 14px;
  font-size: 14px;
}
.login-error {
  margin: 0 2px;
  font-size: 12px;
  color: var(--accent-2);
  line-height: 1.5;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
:root[data-theme='light'] .login-card {
  border-color: rgba(26, 23, 18, 0.07);
}
@media (max-width: 950px) {
  .login-page {
    padding: 20px 16px;
  }
  .login-card {
    padding: 32px 24px 26px;
    border-radius: 24px;
  }
  .login-brand {
    margin-bottom: 30px;
  }
  .login-form input {
    height: 48px;
    font-size: 16px;
  }
  .login-form .btn {
    height: 48px;
  }
}
</style>
