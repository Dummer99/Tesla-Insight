import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { API_PREFIX } from '@tesla-insight/shared';
import { getConfig } from './config/env.js';
import { cacheControlMiddleware } from './middlewares/cache-control.js';
import { attachAuth, authGate } from './middlewares/permission.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { requestIdMiddleware } from './middlewares/request-id.js';
import { apiRouter } from './routes/index.js';

/** 前端构建产物（pnpm build 后生成；存在时由 API 同端口托管，单进程即可自用） */
const WEB_DIST = resolve(dirname(fileURLToPath(import.meta.url)), '../../web/dist');

/**
 * Express 应用工厂（规范 §5.1 请求处理链路）：
 * requestId -> cors/helmet -> json -> (auth/validate 由路由挂载) -> controller -> notFound -> errorHandler
 * 生产/单进程自用：/api 之外优先托管 apps/web/dist 静态文件，未知非 API 路径回退 index.html（SPA 路由）。
 */
export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  // 反向代理（Nginx 同机回环）终止 HTTPS 时，通过 X-Forwarded-Proto 还原 req.secure / req.ip，
  // 否则 Secure Cookie 不会下发、登录限流会把所有请求归到 127.0.0.1（TRUST_PROXY 可按部署拓扑调整）
  app.set('trust proxy', getConfig().TRUST_PROXY);
  app.use(requestIdMiddleware);
  app.use(cacheControlMiddleware);
  app.use(attachAuth);
  app.use(authGate);
  // 高德 JS API 2.0 加载器内部使用 javascript: URL 与动态函数求值，仅在配置了 AMAP_WEB_KEY 时放宽
  // script-src；未启用在线底图时保持严格策略（script-src 'self'）
  const amapEnabled = Boolean(getConfig().AMAP_WEB_KEY);
  const amapScriptSrc = ["'self'", 'https://webapi.amap.com', 'https://*.amap.com'];
  if (amapEnabled) {
    amapScriptSrc.push("'unsafe-inline'", "'unsafe-eval'", 'blob:', 'https://*.amapcdn.com');
  }
  const amapDomains = ['https://*.amap.com', 'https://*.amapcdn.com', 'https://*.autonavi.com'];
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'script-src': amapScriptSrc,
          'style-src': ["'self'", "'unsafe-inline'", 'https://*.amap.com'],
          'img-src': ["'self'", 'data:', 'blob:', ...amapDomains],
          'connect-src': ["'self'", ...amapDomains],
          'font-src': ["'self'", 'data:', 'https://*.amap.com'],
          'frame-src': ["'self'", 'https://*.amap.com'],
          'worker-src': ["'self'", 'blob:'],
          // 服务进程本身是 HTTP（HTTPS 由 Nginx 终止）：保留 upgrade-insecure-requests 会让
          // 局域网 http://<IP>:3000 访问时子资源被浏览器强制升级为 https 而整页加载失败
          'upgrade-insecure-requests': null,
        },
      },
    }),
  );
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(API_PREFIX, apiRouter);

  if (existsSync(resolve(WEB_DIST, 'index.html'))) {
    app.use(express.static(WEB_DIST, { index: false, maxAge: '1h' }));
    // 非 /api 的 GET 一律交给前端路由（/overview、/drives/13 等）
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(resolve(WEB_DIST, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
