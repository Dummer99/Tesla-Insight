# Tesla Insight 部署说明（单进程自用）

> 推荐形态：`apps/api` 进程同时托管构建后的前端静态产物（`apps/web/dist`），单端口 `:3000` 即可使用；
> PWA manifest 与 Service Worker 已内置（生产构建生效，HTTPS 或 localhost 下可「添加到主屏幕」）。

## 1. 前置

- Node.js ≥ 22.18（推荐 24/26 LTS）、pnpm 12
- 可达的 TeslaMate PostgreSQL（只读角色 `teslamate_ro` + app 角色 `tesla_app`，角色分离见 ADR-0007）
- 可选：Redis（`REDIS_URL`，缓存跨进程/重启保留，未配置或不可用时自动降级进程内 LRU）
- 可选：TeslaMate HTTP API（实时状态 / 远程命令）、`FEISHU_WEBHOOK_URL` / `WECOM_WEBHOOK_URL`
- 可选：高德地图 JS API 2.0 Key（`AMAP_WEB_KEY` + `AMAP_SECURITY_CODE`，配置后在轨迹/热力图切换在线底图）

## 2. 首次部署

```bash
cd src
cp .env.example .env      # 填写 DATABASE_URL / TESLAMATE_DSN 等（.env 已被 gitignore，禁止提交）
pnpm install --frozen-lockfile
pnpm prisma:migrate       # 应用 app schema 迁移（需要 DATABASE_URL）
pnpm build                # 自动 prisma generate → 构建 shared → api → web
pnpm gate                 # 可选：本地跑全量门禁（含 167 个单测、覆盖率、OpenAPI、E2E 前检查）
pnpm e2e                  # 可选：无头 Chrome 跑前端 E2E（需设置 CHROME_PATH）
```

> 首次部署/升级不需要手工执行 `prisma generate`：`pnpm build` / `pnpm typecheck` / `pnpm test` 会先自动生成 Prisma Client（输出在 `apps/api/src/generated/`，不入库）。

## 3. 运行

### 方式 A：PM2（推荐常驻）

```bash
cd src
pnpm pm2:start            # 等价：pm2 start ecosystem.config.cjs
pm2 status
pm2 logs tesla-insight-api
pm2 save
```

`ecosystem.config.cjs` 以 `apps/api` 为工作目录运行 `dist/server.js`（`NODE_ENV=production`），服务端会自动读取 `src/.env`；
内置任务随进程运行：电池快照采集（10 分钟）、告警评估（15 分钟）、物化快照刷新（`SYNC_REFRESH_INTERVAL_MINUTES`，默认 15 分钟）。

### 方式 B：单命令（无需 PM2）

```bash
cd src && pnpm start      # 构建 + 启动 http://localhost:3000
```

### 方式 C：Nginx 前置（HTTPS / 反代，公网暴露必须）

```nginx
server {
  listen 443 ssl;
  server_name tesla.example.com;
  # ssl_certificate / ssl_certificate_key ...（建议 certbot）

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
server {
  listen 80;
  server_name tesla.example.com;
  return 301 https://$host$request_uri;
}
```

- 服务端 `TRUST_PROXY` 默认 `loopback`（仅信任同机 Nginx）：通过 `X-Forwarded-Proto: https` 还原 `req.secure`，登录 Cookie 才会带 `Secure`，登录限流也按真实客户端 IP 计数。若 Nginx 不在同机（Docker 网桥等），按实际设置 `TRUST_PROXY`（如 `uniquelocal` 或代理跳数 `1`）。
- 若单独托管 `apps/web/dist`，把 `/api/` 反代到 API 端口，并确保 `VITE_API_BASE_URL` 为同源 `/api/v1`（默认）。
- 响应头已内置安全策略（CSP / HSTS / X-Frame-Options 等）：CSP 已放行高德 JS API 与瓦片域名，且**不含** `upgrade-insecure-requests`，因此局域网 `http://<IP>:3000` 也能正常加载资源。

## 4. 登录鉴权（公网暴露前必须）

未配置 `AUTH_*` 时服务运行在**本地单用户模式**（无登录，任何能访问端口的人都能读取数据与操作配置）；生产模式启动日志会打印警告。
公网暴露前在 `src/.env` 配置三项并重启：

```bash
cd src
pnpm auth:hash '你的强密码'   # 输出 AUTH_PASSWORD_HASH=scrypt$<salt>$<hash>
```

```dotenv
AUTH_USERNAME=owner
AUTH_PASSWORD_HASH=scrypt$<salt>$<hash>
AUTH_SESSION_SECRET=<至少 32 字符随机串，例如 openssl rand -hex 32>
AUTH_SESSION_TTL_HOURS=168
```

- 登录后下发 httpOnly + SameSite=Lax + Secure（HTTPS 反代下）Cookie `ti_session`，原生/API 客户端也可用 `Authorization: Bearer <token>`；
- 连续 5 次失败/10 分钟按 IP 返回 429；登出在进程内吊销令牌（单实例部署；多实例需会话存储，见 ADR-0012/0015）。
- 同时建议：限制数据库端口不对公网开放；`FEATURE_REMOTE_COMMAND` 保持 `false` 除非确需远程控制。

## 5. 前端 PWA / 移动端

- 生产构建后浏览器在**安全上下文**（HTTPS 或 `http://localhost:3000`）会注册 `/sw.js`：应用壳与静态资源离线缓存，`/api` 请求不缓存（由服务端 TTL 缓存控制）。
- 手机访问：同局域网可用 `http://<本机IP>:3000` 正常浏览（无 SW 离线缓存）；要安装为 PWA / 离线使用，请通过 HTTPS 域名访问。

## 6. 可选配置

```dotenv
# 同步 / 物化快照刷新间隔（分钟，默认 15）
SYNC_REFRESH_INTERVAL_MINUTES=15
# 反向代理信任策略（默认 loopback；同机 Nginx 无需修改）
# TRUST_PROXY=loopback
# 可选 Redis（不配置或连接失败时自动降级本地 LRU）
# REDIS_URL=redis://:password@127.0.0.1:6379
# 高德底图（配置后轨迹回放/热力图可切换在线底图；未配置时仅离线示意底图）
# AMAP_WEB_KEY=...
# AMAP_SECURITY_CODE=...
# TeslaMate HTTP API（实时状态 / 远程命令）
TESLAMATE_API_URL=http://<teslamate-api>:4000
TESLAMATE_API_TOKEN=<token>
FEATURE_REMOTE_COMMAND=false    # 默认 false；开启前先确认 TeslaMate 命令 API 可用
FEISHU_WEBHOOK_URL=...          # 告警推送（可选）
WECOM_WEBHOOK_URL=...           # 告警推送（可选）
```

部署后自检：

- `curl http://127.0.0.1:3000/api/v1/health` 返回 `code=0`
- 浏览器打开首页各页正常；`设置 → 同步与物化快照` 可点「立即刷新物化快照」
- 若启用了登录，未登录访问任意页面应跳转 `/login`，`/api/v1/stats/overview` 未带会话应返回 401

## 7. 备份与日志

- **备份 app schema**（围栏、电价、行程标注、费用覆盖、电池快照、告警、保养、物化快照等自建数据，不备份 TeslaMate 原库）：
  ```bash
  cd src && pnpm backup:app    # 需要本机安装 pg_dump；输出到仓库根 backups/app-schema-<时间>.dump（已 gitignore）
  # 恢复：
  pg_restore --schema=app --no-owner --no-privileges --clean --if-exists -d "$DATABASE_URL" backups/app-schema-<时间>.dump
  ```
  建议加入 crontab 每日执行（例如 `0 3 * * * cd /path/to/src && pnpm backup:app >> /var/log/tesla-insight-backup.log 2>&1`），并定期把 `backups/` 同步到异地。
- **日志**：服务写 stdout（PM2 接管），`pm2 logs tesla-insight-api` 查看；长期运行建议安装 `pm2-logrotate`（`pm2 install pm2-logrotate`，设置 `max_size=10M`、`retain=14`）。健康检查端点 `GET /api/v1/health` 可接入 uptime 监控。
- **传输安全**：若数据库/Redis 跨公网访问，请使用 TLS（PostgreSQL 连接串追加 `?sslmode=require`；Redis 使用 `rediss://`）或走内网/VPN；生产环境请为高德 Key 配置域名白名单。

## 8. 升级与回滚

- 升级：`git pull && cd src && pnpm install --frozen-lockfile && pnpm prisma:migrate && pnpm build && pm2 restart tesla-insight-api`
- 回滚：切回上一提交重复上述步骤；`app` 迁移均为新增表/列，不影响 TeslaMate 数据库。
- 本地开发：`pnpm --filter @tesla-insight/api dev`（:3000）+ `pnpm --filter @tesla-insight/web dev`（:5173，`/api` 代理到 3000）。
