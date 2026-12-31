import type { AuthContext } from '../../middlewares/permission.js';

export {};

declare global {
  namespace Express {
    interface Request {
      /** requestId 中间件写入的请求标识 */
      requestId: string;
      /** 是否跳读缓存（x-bypass-cache: 1，手工刷新） */
      bypassCache: boolean;
      /** 鉴权上下文（规范 §5.9；启用登录时由 attachAuth 校验会话注入，未启用时为本地单用户） */
      auth?: AuthContext;
      /** Zod 校验中间件写入的已校验入参；Controller 只允许读取此对象 */
      validated: {
        body?: unknown;
        query?: unknown;
        params?: unknown;
      };
    }
  }
}
