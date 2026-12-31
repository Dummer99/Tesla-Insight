/**
 * G09 文件与目录命名门禁（规范 §4.1）。
 * - 目录：kebab-case；禁止 misc / temp / new / final
 * - 后端（apps/api/src）：模块顶层只允许 index.ts 或 <name>.<role>.ts；
 *   role ∈ controller|service|repository|routes|schema|mapper|types|errors；其余为 kebab-case .ts / .sql
 * - 前端（apps/web/src）：组件 PascalCase.vue；composable useXxx.ts；其余为 kebab-case .ts
 * - packages/<name>/src：kebab-case .ts；scripts/：kebab-case .mjs
 * - 任意路径禁止空格、中文等非 ASCII 字符
 */
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KEBAB_TS = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*\.ts$/;
const KEBAB_SQL = /^[a-z0-9]+(?:-[a-z0-9]+)*\.sql$/;
const KEBAB_MJS = /^[a-z0-9]+(?:-[a-z0-9]+)*\.mjs$/;
const PASCAL_VUE = /^[A-Z][A-Za-z0-9]*\.vue$/;
const USE_COMPOSABLE_TS = /^use[A-Z][A-Za-z0-9]*\.ts$/;
const MODULE_FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)+\.ts$/;
const BANNED_DIRS = new Set(['misc', 'temp', 'new', 'final']);
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', 'generated']);

/** 扫描根：[绝对路径, 分类] */
const SCAN_ROOTS = [
  [resolve(ROOT, 'apps/api/src'), 'api'],
  [resolve(ROOT, 'apps/api/prisma'), 'prisma'],
  [resolve(ROOT, 'apps/web/src'), 'web'],
  [resolve(ROOT, 'packages/shared/src'), 'shared'],
  [resolve(ROOT, 'packages/config'), 'config'],
  [resolve(ROOT, 'scripts'), 'scripts'],
];

const errors = [];

function checkBasicName(name, kind) {
  if (/\s/.test(name)) {
    errors.push(`名称禁止包含空格: ${kind} "${name}"`);
    return false;
  }
  if (!/^[\x21-\x7E]+$/.test(name)) {
    errors.push(`名称禁止包含中文/非 ASCII 字符: ${kind} "${name}"`);
    return false;
  }
  return true;
}

function checkFile(filePath, category) {
  const fileName = filePath.split(/[\\/]/).pop();
  if (!checkBasicName(fileName, 'file')) return;

  const rel = relative(ROOT, filePath).replace(/\\/g, '/');

  if (fileName.endsWith('.spec.ts') || fileName.endsWith('.test.ts')) {
    const base = fileName.replace(/\.(spec|test)\.ts$/, '');
    if (!KEBAB_TS.test(`${base}.ts`)) errors.push(`测试文件必须为 kebab-case: ${rel}`);
    return;
  }

  if (category === 'api') {
    const relParts = relative(resolve(ROOT, 'apps/api/src'), filePath)
      .replace(/\\/g, '/')
      .split('/');
    const dirs = relParts.slice(0, -1);
    if (fileName.endsWith('.sql')) {
      if (!KEBAB_SQL.test(fileName)) errors.push(`SQL 文件必须为 kebab-case.sql: ${rel}`);
      return;
    }
    if (!fileName.endsWith('.ts')) return;
    if (dirs[0] === 'modules' && dirs.length === 2) {
      if (fileName === 'index.ts') return;
      // 模块顶层文件：<name>.<role>.ts（kebab-case 角色后缀，推荐角色见治理文档 §3）
      if (!MODULE_FILE.test(fileName)) {
        errors.push(
          `模块顶层文件必须为 index.ts 或 <name>.<role>.ts（如 drive.controller.ts / drive.downsample.ts）: ${rel}`,
        );
      }
      return;
    }
    if (!KEBAB_TS.test(fileName)) errors.push(`后端文件必须为 kebab-case .ts: ${rel}`);
    return;
  }

  if (category === 'web') {
    if (fileName.endsWith('.vue')) {
      if (!PASCAL_VUE.test(fileName)) errors.push(`Vue 组件必须为 PascalCase.vue: ${rel}`);
      return;
    }
    if (!fileName.endsWith('.ts')) return;
    if (USE_COMPOSABLE_TS.test(fileName) || KEBAB_TS.test(fileName)) return;
    errors.push(`前端文件必须为 kebab-case.ts / useXxx.ts / PascalCase.vue: ${rel}`);
    return;
  }

  if (category === 'scripts') {
    if (fileName.endsWith('.mjs') && !KEBAB_MJS.test(fileName)) {
      errors.push(`脚本必须为 kebab-case.mjs: ${rel}`);
    }
    return;
  }

  // shared / config / prisma
  if (fileName.endsWith('.ts') && !KEBAB_TS.test(fileName)) {
    errors.push(`文件必须为 kebab-case .ts: ${rel}`);
  }
}

function walk(dir, category) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (SKIP_DIRS.has(name)) continue;
      // Prisma 迁移目录命名由迁移工具决定：<14 位时间戳>_<snake_case>
      if (category === 'prisma' && /[\\/]migrations$/.test(dir)) {
        if (!/^\d{14}_[a-z0-9]+(?:_[a-z0-9]+)*$/.test(name)) {
          errors.push(
            `Prisma 迁移目录必须为 <timestamp>_<snake_case>: ${relative(ROOT, full).replace(/\\/g, '/')}`,
          );
        }
        continue;
      }
      checkBasicName(name, 'dir');
      if (BANNED_DIRS.has(name.toLowerCase())) {
        errors.push(`禁止的目录名 "${name}"（misc/temp/new/final）: ${relative(ROOT, full)}`);
      } else if (!KEBAB.test(name)) {
        errors.push(`目录必须为 kebab-case: ${relative(ROOT, full).replace(/\\/g, '/')}`);
      }
      walk(full, category);
    } else {
      checkFile(full, category);
    }
  }
}

for (const [dir, category] of SCAN_ROOTS) {
  walk(dir, category);
}

if (errors.length > 0) {
  console.error('[check-names] 失败：');
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log('[check-names] 通过');
