import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MODULES_DIR = resolve(ROOT, 'apps/api/src/modules');
const ROUTES_INDEX = resolve(ROOT, 'apps/api/src/routes/index.ts');
const API_PREFIX = '/api/v1';

/** 将 Express 路径参数 :id 转为 OpenAPI 的 {id} */
export function toOpenApiPath(path) {
  return path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

function joinPath(prefix, routePath) {
  const joined = `${prefix}${routePath}`.replace(/\/+/g, '/');
  return joined.length > 1 ? joined.replace(/\/$/, '') : joined;
}

/**
 * 扫描 Express 路由（routes/index.ts 挂载表 + 各模块 *.routes.ts + 直接路由）：
 * 返回 [{ method, expressPath, path, routerVar }]，path 为含 /api/v1 前缀的 OpenAPI 路径。
 */
export function scanRoutes() {
  const mounts = new Map();
  const direct = [];
  const indexSource = readFileSync(ROUTES_INDEX, 'utf8');
  for (const match of indexSource.matchAll(/apiRouter\.use\('([^']+)',\s*([A-Za-z0-9_]+)\)/g)) {
    mounts.set(match[2], match[1]);
  }
  for (const match of indexSource.matchAll(/apiRouter\.(get|post|put|delete|patch)\('([^']+)'/g)) {
    direct.push({ method: match[1].toUpperCase(), routePath: match[2], routerVar: 'apiRouter' });
  }

  const routes = [];
  for (const name of readdirSync(MODULES_DIR)) {
    const moduleDir = join(MODULES_DIR, name);
    if (!statSync(moduleDir).isDirectory()) continue;
    for (const file of readdirSync(moduleDir)) {
      if (!file.endsWith('.routes.ts')) continue;
      const source = readFileSync(join(moduleDir, file), 'utf8');
      for (const match of source.matchAll(
        /([A-Za-z0-9_]+)\.(get|post|put|delete|patch)\(\s*'([^']+)'/g,
      )) {
        routes.push({
          routerVar: match[1],
          method: match[2].toUpperCase(),
          routePath: match[3],
          file: `apps/api/src/modules/${name}/${file}`,
        });
      }
    }
  }

  const result = [];
  for (const route of routes) {
    const mount = mounts.get(route.routerVar);
    if (mount === undefined) {
      // 未挂载的路由器：保留为异常项交由检查脚本报告
      result.push({
        method: route.method,
        path: toOpenApiPath(joinPath(API_PREFIX, route.routePath)),
        routerVar: route.routerVar,
        mounted: false,
        file: route.file,
      });
      continue;
    }
    result.push({
      method: route.method,
      path: toOpenApiPath(joinPath(joinPath(API_PREFIX, mount), route.routePath)),
      routerVar: route.routerVar,
      mounted: true,
      file: route.file,
    });
  }
  for (const item of direct) {
    result.push({
      method: item.method,
      path: toOpenApiPath(joinPath(API_PREFIX, item.routePath)),
      routerVar: 'apiRouter',
      mounted: true,
      file: 'apps/api/src/routes/index.ts',
    });
  }
  return result;
}

/** shared DTO 导出的 interface / type 名（供 OpenAPI 组件同步检查） */
export function scanSharedTypes() {
  const source = readFileSync(resolve(ROOT, 'packages/shared/src/types/dto.ts'), 'utf8');
  const names = new Set();
  for (const match of source.matchAll(/^export\s+(?:interface|type)\s+([A-Za-z0-9_]+)/gm)) {
    names.add(match[1]);
  }
  return [...names].sort();
}

export function routeTag(path) {
  const segments = path
    .replace(/^\/api\/v1\//, '')
    .split('/')
    .filter(Boolean);
  const first = segments[0] ?? 'root';
  const map = {
    cars: '车辆基础',
    drives: '行程',
    charges: '充电',
    'charging-cost': '电价配置',
    stats: '统计',
    settings: '设置',
    battery: '电池',
    location: '地理',
    alerts: '告警',
    command: '远程命令',
    maintenance: '保养',
    auth: '鉴权',
    channels: '通道',
    sync: '同步',
    health: '健康检查',
  };
  return map[first] ?? first;
}
