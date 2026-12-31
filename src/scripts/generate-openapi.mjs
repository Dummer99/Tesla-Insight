/**
 * 生成 docs/openapi.json（OpenAPI 3.1 契约基线，G14）。
 * 用法：node scripts/generate-openapi.mjs
 * - paths 与 Express 路由一一对应（含 /api/v1 前缀，servers 为 "/"）；
 * - components.schemas 覆盖 packages/shared/src/types/dto.ts 的全部导出类型（x-shared-type 标注同源类型）。
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ROOT, routeTag, scanRoutes, scanSharedTypes } from './openapi-routes.mjs';

const routes = scanRoutes();
const sharedTypes = scanSharedTypes();

const envelope = {
  type: 'object',
  required: ['code', 'message', 'data', 'requestId'],
  properties: {
    code: { type: 'integer', description: '0 表示成功；非 0 为业务错误码' },
    message: { type: 'string' },
    data: {},
    requestId: { type: 'string' },
  },
};

function pathParams(path) {
  return [...path.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((match) => ({
    name: match[1],
    in: 'path',
    required: true,
    schema: { type: 'string' },
  }));
}

const paths = {};
for (const route of routes) {
  if (!route.mounted) continue;
  const item = (paths[route.path] ??= {});
  const method = route.method.toLowerCase();
  const successCode =
    method === 'post' && route.path.endsWith('/login')
      ? '200'
      : method === 'post' &&
          !route.path.includes('/command') &&
          !route.path.includes('/refresh') &&
          !route.path.includes('/evaluate') &&
          !route.path.includes('/acknowledge') &&
          !route.path.includes('/logout') &&
          !route.path.includes('/test')
        ? '201'
        : '200';
  const parameters = pathParams(route.path);
  const operation = {
    tags: [routeTag(route.path)],
    summary: `${route.method} ${route.path}`,
    operationId: `${method}_${route.path.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}`,
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(method === 'post' || method === 'put' || method === 'patch'
      ? {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object' } } },
          },
        }
      : {}),
    responses: {
      [successCode]: {
        description: '成功（统一包络 { code, message, data, requestId }）',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiEnvelope' } } },
      },
      default: {
        description: '失败（AppError 统一错误响应）',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiEnvelope' } } },
      },
    },
  };
  // 存在多个成功状态码（如 201）时校验脚本允许 200/201 任一
  item[method] = operation;
}

const schemas = { ApiEnvelope: envelope };
for (const name of sharedTypes) {
  schemas[name] = {
    'x-shared-type': name,
    description: `packages/shared/src/types/dto.ts 导出的 ${name}`,
  };
}

const document = {
  openapi: '3.1.0',
  info: {
    title: 'Tesla Insight API',
    version: '0.1.0',
    description:
      '个人 TeslaMate 数据分析应用 API 契约（G14：与 Express 路由及 packages/shared DTO 同源校验）。',
  },
  servers: [{ url: '/' }],
  tags: [
    ...new Set(routes.filter((route) => route.mounted).map((route) => routeTag(route.path))),
  ].map((name) => ({ name })),
  paths,
  components: { schemas },
};

const target = resolve(ROOT, '../docs/openapi.json');
writeFileSync(target, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
console.log(
  `[openapi] 已生成 docs/openapi.json：${routes.filter((route) => route.mounted).length} 个操作，${sharedTypes.length} 个共享类型`,
);
