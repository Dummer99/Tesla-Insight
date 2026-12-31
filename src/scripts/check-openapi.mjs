/**
 * G14 接口契约一致性门禁（ADR-0015）：
 * 1. docs/openapi.json 必须为 OpenAPI 3.x；
 * 2. OpenAPI paths+method 与 Express 实际路由集合完全一致（含 /api/v1 前缀；未挂载路由器报错）；
 * 3. 每个操作包含 tags / summary / responses（200 或 201）、路径参数声明完整；
 * 4. 所有 $ref 可解析；components.schemas 的 x-shared-type 与 shared dto.ts 导出类型集合完全一致。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, scanRoutes, scanSharedTypes } from './openapi-routes.mjs';

const SPEC_PATH = resolve(ROOT, '../docs/openapi.json');
const errors = [];

let spec;
try {
  spec = JSON.parse(readFileSync(SPEC_PATH, 'utf8'));
} catch (error) {
  console.error(`[check-openapi] 无法解析 docs/openapi.json: ${error.message}`);
  process.exit(1);
}

if (typeof spec.openapi !== 'string' || !spec.openapi.startsWith('3.')) {
  errors.push('openapi 字段必须为 3.x');
}
if (!spec.info?.title || !spec.info?.version) errors.push('info.title / info.version 缺失');
if (!spec.paths || typeof spec.paths !== 'object') errors.push('paths 缺失');

// ---- 1. 路由集合比对 ----
const actual = new Map();
for (const route of scanRoutes()) {
  if (!route.mounted) {
    errors.push(
      `路由未挂载到 apiRouter（或挂载变量名未识别）: ${route.method} ${route.path} (${route.file})`,
    );
    continue;
  }
  actual.set(`${route.method} ${route.path}`, route);
}
const documented = new Map();
const METHODS = new Set(['get', 'post', 'put', 'delete', 'patch']);
for (const [path, item] of Object.entries(spec.paths ?? {})) {
  if (!item || typeof item !== 'object') continue;
  for (const method of Object.keys(item)) {
    if (!METHODS.has(method.toLowerCase())) continue;
    documented.set(`${method.toUpperCase()} ${path}`, {
      path,
      method: method.toUpperCase(),
      operation: item[method],
    });
  }
}
for (const key of actual.keys()) {
  if (!documented.has(key))
    errors.push(`OpenAPI 缺少路由: ${key}（运行 node scripts/generate-openapi.mjs 更新）`);
}
for (const key of documented.keys()) {
  if (!actual.has(key)) errors.push(`OpenAPI 多出未实现路由: ${key}`);
}

// ---- 2. 操作结构 + 路径参数 ----
for (const [key, entry] of documented) {
  const op = entry.operation;
  if (!op || typeof op !== 'object') {
    errors.push(`${key} 操作定义非法`);
    continue;
  }
  if (!Array.isArray(op.tags) || op.tags.length === 0) errors.push(`${key} 缺少 tags`);
  if (typeof op.summary !== 'string' || op.summary.length === 0) errors.push(`${key} 缺少 summary`);
  const responses = op.responses ?? {};
  if (!responses['200'] && !responses['201'] && !responses['204']) {
    errors.push(`${key} 缺少 200/201/204 成功响应定义`);
  }
  const declaredParams = new Set([
    ...(spec.paths[entry.path]?.parameters ?? []).map((param) => param?.name),
    ...(op.parameters ?? []).map((param) => param?.name),
  ]);
  for (const match of entry.path.matchAll(/\{([A-Za-z0-9_]+)\}/g)) {
    if (!declaredParams.has(match[1])) errors.push(`${key} 缺少路径参数声明: ${match[1]}`);
  }
}

// ---- 3. $ref 解析 ----
function walk(value, visit) {
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
  } else if (value && typeof value === 'object') {
    visit(value);
    for (const child of Object.values(value)) walk(child, visit);
  }
}
const refs = new Set();
walk(spec, (node) => {
  if (typeof node.$ref === 'string') refs.add(node.$ref);
});
for (const ref of refs) {
  if (!ref.startsWith('#/')) {
    errors.push(`不支持外部 $ref: ${ref}`);
    continue;
  }
  let cursor = spec;
  for (const segment of ref.slice(2).split('/')) {
    cursor = cursor?.[segment];
    if (cursor === undefined) break;
  }
  if (cursor === undefined) errors.push(`$ref 无法解析: ${ref}`);
}

// ---- 4. 共享类型同步 ----
const sharedNames = scanSharedTypes();
const documentedShared = new Set();
for (const [name, schema] of Object.entries(spec.components?.schemas ?? {})) {
  const sharedType = schema?.['x-shared-type'];
  if (typeof sharedType !== 'string') continue;
  documentedShared.add(sharedType);
  if (!sharedNames.includes(sharedType)) {
    errors.push(`components.schemas.${name} 引用了不存在的共享类型: ${sharedType}`);
  }
}
for (const name of sharedNames) {
  if (!documentedShared.has(name)) errors.push(`OpenAPI components 缺少共享 DTO 类型: ${name}`);
}

if (errors.length > 0) {
  console.error(`[check-openapi] 失败（${errors.length} 项）：`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log(
  `[check-openapi] 通过（${documented.size} 个操作 ↔ Express 路由一致；${sharedNames.length} 个共享 DTO 类型已登记）`,
);
