/**
 * G12 指标口径一致门禁：
 * 1. packages/shared/src/metrics/registry.ts 的指标 ID 集合 ↔ docs/ARCHITECTURE_GOVERNANCE.md 附录 A 完全一致；
 * 2. API 源码中出现的 metricId 字面量必须已登记于 registry。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REGISTRY_PATH = resolve(ROOT, 'packages/shared/src/metrics/registry.ts');
const APPENDIX_PATH = resolve(ROOT, '../docs/ARCHITECTURE_GOVERNANCE.md');
const API_SRC = resolve(ROOT, 'apps/api/src');

const errors = [];

let registrySource;
let appendixMarkdown;
try {
  registrySource = readFileSync(REGISTRY_PATH, 'utf8');
  appendixMarkdown = readFileSync(APPENDIX_PATH, 'utf8');
} catch (error) {
  console.error(`[check-metrics] 无法读取输入文件: ${error.message}`);
  process.exit(1);
}

const registryIds = [
  ...new Set([...registrySource.matchAll(/^\s*id:\s*'([^']+)'\s*,\s*$/gm)].map((m) => m[1])),
];

const appendixSection = appendixMarkdown.split('## 附录 A')[1]?.split('## 附录 B')[0] ?? '';
const appendixIds = [
  ...new Set([...appendixSection.matchAll(/^\|\s*`([a-z]+\.[a-z_]+)`\s*\|/gm)].map((m) => m[1])),
];

if (appendixIds.length === 0) {
  errors.push('未能从 ARCHITECTURE_GOVERNANCE.md 附录 A 解析出任何指标 ID');
}
if (registryIds.length === 0) {
  errors.push('未能从 registry.ts 解析出任何指标 ID');
}

const registrySet = new Set(registryIds);
const appendixSet = new Set(appendixIds);

for (const id of appendixIds) {
  if (!registrySet.has(id)) errors.push(`registry.ts 缺少附录 A 指标: ${id}`);
}
for (const id of registryIds) {
  if (!appendixSet.has(id)) errors.push(`registry.ts 存在附录 A 未登记的指标: ${id}`);
}

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === 'generated') continue;
      walk(full, acc);
    } else if (full.endsWith('.ts') && !full.endsWith('.spec.ts')) {
      acc.push(full);
    }
  }
  return acc;
}

let literalCount = 0;
try {
  for (const file of walk(API_SRC)) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/metricId\s*:\s*['"]([^'"]+)['"]/g)) {
      literalCount += 1;
      if (!registrySet.has(match[1])) {
        errors.push(
          `API 使用了未登记的 metricId "${match[1]}": ${relative(ROOT, file).replace(/\\/g, '/')}`,
        );
      }
    }
  }
} catch (error) {
  errors.push(`扫描 API 源码失败: ${error.message}`);
}

if (errors.length > 0) {
  console.error('[check-metrics] 失败：');
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `[check-metrics] 通过（registry ${registryIds.length} 项 ↔ 附录 A ${appendixIds.length} 项；API 引用 ${literalCount} 处）`,
);
