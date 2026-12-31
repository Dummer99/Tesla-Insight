import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import pluginVue from 'eslint-plugin-vue';
import globals from 'globals';
import localPlugin from './packages/config/eslint/local-plugin.mjs';

const G13_DATE = 'local/no-timezone-less-date';
const G13_UNITS = 'local/no-unit-conversion-in-business';
const G13_GCJ02 = 'local/no-gcj02-persist';
const NO_PROCESS_ENV = 'local/no-process-env-outside-config';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      'apps/api/src/generated/**',
      'pnpm-lock.yaml',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],

  // 通用 TypeScript / JavaScript 文件
  {
    files: ['**/*.{ts,mjs,js}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },

  // 后端源码
  {
    files: ['apps/api/src/**/*.ts'],
    languageOptions: { globals: globals.node },
    plugins: { local: localPlugin },
    rules: {
      [G13_DATE]: 'error',
      [G13_UNITS]: 'error',
      [G13_GCJ02]: 'error',
      [NO_PROCESS_ENV]: 'error',
      'no-console': 'error',
    },
  },
  // config 目录是唯一允许读取 process.env 的地方
  {
    files: ['apps/api/src/config/**/*.ts'],
    rules: { [NO_PROCESS_ENV]: 'off' },
  },
  // 测试文件允许读取 process.env 构造环境
  {
    files: ['**/*.spec.ts', '**/*.test.ts'],
    rules: { [NO_PROCESS_ENV]: 'off', 'no-console': 'off' },
  },

  // 前端源码（ts + vue）
  {
    files: ['apps/web/src/**/*.{ts,vue}'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        parser: tseslint.parser,
        sourceType: 'module',
        extraFileExtensions: ['.vue'],
      },
    },
    plugins: { local: localPlugin },
    rules: {
      [G13_DATE]: 'error',
      [G13_UNITS]: ['error', { allowedFiles: ['**/apps/web/src/utils/units.ts'] }],
      [G13_GCJ02]: ['error', { allowedFiles: ['**/apps/web/src/utils/geo.ts'] }],
      [NO_PROCESS_ENV]: 'error',
      'no-console': 'error',
      'vue/multi-word-component-names': 'off',
      // 模板排版交由 Prettier，不启用 vue 的格式类规则以免与 Prettier 冲突
      'vue/singleline-html-element-content-newline': 'off',
      'vue/multiline-html-element-content-newline': 'off',
      'vue/max-attributes-per-line': 'off',
      'vue/first-attribute-linebreak': 'off',
      'vue/html-self-closing': 'off',
      'vue/html-indent': 'off',
      'vue/html-closing-bracket-newline': 'off',
      'vue/html-closing-bracket-spacing': 'off',
      'vue/attributes-order': 'off',
      'vue/html-quotes': 'off',
    },
  },

  // PWA Service Worker（浏览器 ServiceWorker 全局：self / caches / fetch / Response）
  {
    files: ['apps/web/public/sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },

  // Node 侧配置、脚本与构建配置
  {
    files: [
      'scripts/**/*.mjs',
      '*.{mjs,cjs,js}',
      'packages/config/**/*.mjs',
      'apps/web/vite.config.ts',
    ],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off' },
  },
);
