# ADR-0012 真实单账号登录鉴权（替换 attachLocalAuth）

- 状态：已接受
- 日期：2026-12-31
- 决策者：架构负责人（本项目单人维护）

## 背景

此前 `attachLocalAuth` 无条件注入本地通配主体（`local`），权限码链路形同虚设，任何能访问服务的人都可读取车辆数据与执行远程命令。需求：真实单账号登录替换 `attachLocalAuth`，不引入第三方依赖，凭据只进环境变量。

## 决策

1. **配置（仅环境变量，`config/env.ts` 校验）**
   - `AUTH_USERNAME`（1–64 字符）、`AUTH_PASSWORD_HASH`（`scrypt$<saltHex>$<hashHex>`）、`AUTH_SESSION_SECRET`（≥32 字符）、`AUTH_SESSION_TTL_HOURS`（默认 168）。
   - **部分配置即报错**（superRefine）：三项必须同时存在且格式合法，避免“以为开了登录实际没开”。
   - **未配置时保持本地单用户模式**（`status.enabled=false, authenticated=true`），与旧行为一致，避免升级即失联；部署文档要求公网/多人可达环境必须配置三项。
   - 口令哈希脚本 `scripts/hash-password.mjs`（`pnpm auth:hash '<password>'`）：scrypt（N=16384, r=8, p=1, keylen=64）+ 16 字节随机盐；`.env` 仍 gitignored，禁止提交。
2. **会话令牌（无状态 HMAC-SHA256）**
   - 载荷 `{ sub, iat, exp }`，令牌 `<base64url(payload)>.<base64url(HMAC-SHA256(secret, payload))>`；校验使用 `timingSafeEqual`，过期/篡改/错误密钥一律视为无效。
   - 传递方式：登录响应同时 **Set-Cookie `ti_session`（httpOnly, SameSite=Lax, path=/, secure 跟随 req.secure）** 与返回 `token` 字段（供原生/跨端客户端以 `Authorization: Bearer` 使用）。
   - 登出：服务端吊销令牌（进程内吊销表，按 exp 清理）并清 Cookie，令牌立即失效；重启清零（单进程个人部署可接受，多实例需替换为 Redis，另行 ADR）。
3. **中间件链路**
   - `attachAuth`（替换 `attachLocalAuth`）：启用登录时从 Cookie / Bearer 提取并校验令牌（且未吊销）后注入 `req.auth = { userId: username, permissions: ['*'] }`；未启用时注入本地主体。
   - `authGate`（全局闸门，挂在 `attachAuth` 之后）：启用登录后，除 `API_PREFIX` 下的公开端点 `/health`、`/auth/login`、`/auth/status`、`/auth/logout` 与静态资源外，未认证请求一律 `401 UNAUTHORIZED`；后续 `requirePermission` / `assertPermission` 权限码链路保持不变。
   - 返回 401 时前端统一跳转登录页。
4. **认证模块（`modules/auth`）**
   - `POST /api/v1/auth/login`：固定错误信息「用户名或密码错误」；用户名不匹配也执行一次 scrypt（固定占位哈希）以降低用户名枚举时序差异；同一来源 10 分钟最多 5 次失败，超限返回 `429 TOO_MANY_REQUESTS`（新增错误码并登记 HTTP 映射）；成功后清零计数。
   - `GET /api/v1/auth/status`：`{ enabled, authenticated, username }`。
   - `POST /api/v1/auth/logout`：吊销并清 Cookie。
   - 登录接口仅接受 JSON（`application/json`），配合 SameSite=Lax 缓解 CSRF；Cookie 认证仅用于同源 Web，跨域不启用 CORS credentials。
5. **前端**
   - `stores/auth.store.ts`：会话状态机；状态接口不可达按未登录处理（fail-closed）。
   - 路由守卫：`/login` 为公开路由（meta.public，不渲染 AppShell）；启用登录且未认证时一律重定向 `/login?redirect=…`；已登录访问 `/login` 回 `/overview`。
   - 登录页 `views/LoginView.vue`（曜石极简风格，仅用户名/密码/错误提示）；`http.ts` 收到 `UNAUTHORIZED` 广播 `ti:unauthorized` 事件，`main.ts` 统一跳转登录页；AppShell 顶栏提供退出登录按钮并展示账号名。
   - 未启用登录时前端完全无感，不出现登录页。

## 备选方案与放弃原因

- 引入 Passport/JWT 第三方库：单账号无需 OAuth 流程与依赖体积，Node `crypto` 足够，放弃。
- 会话存数据库 / Redis：单进程足够且避免额外表与外部依赖；吊销表放进程内，多实例场景留待后续，放弃。
- 明文 `AUTH_PASSWORD` 环境变量：易被日志/进程列表泄露，强制哈希格式，放弃。
- 仅 Bearer 不使用 Cookie：浏览器需把令牌放 localStorage，放大 XSS 影响；采用 httpOnly Cookie 为 Web 主通道、Bearer 留给原生，放弃仅 Bearer。
- 未配置时直接拒绝启动/拒绝全部请求：会让既有单人本地部署升级后不可用；改为显式本地模式 + 启动配置校验，公网部署必须配置（文档强约束），放弃 fail-closed 到不可用。

## 影响（架构 / 数据 / 性能 / 运维 / 安全）

- 数据：无新增表/迁移；无持久化会话。
- 性能：登录一次 scrypt（约 40 ms）仅发生在登录接口；每请求一次 HMAC 校验（微秒级）。
- 安全：默认口令不落库不出日志；`api error details` 不回显凭据；Cookie httpOnly + SameSite=Lax；限流与吊销降低暴力破解与令牌泄露风险。
- 运维：`.env.example` 已列出配置说明与 `pnpm auth:hash` 用法；新增 `TOO_MANY_REQUESTS` 错误码（429）。
- 兼容性：未配置 AUTH_* 时行为与旧 `attachLocalAuth` 完全一致。

## 落地与回滚

单测覆盖口令哈希、令牌签名/篡改/过期/吊销、提取、登录限流与状态；真实 HTTP 联调覆盖未启用模式、401 门禁、Cookie/Bearer、登出吊销。回滚：恢复 `attachLocalAuth` 即可，无数据变更。
