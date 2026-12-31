/**
 * PM2 部署配置（单进程：API 同端口托管构建后的前端静态产物）。
 * 使用前：在 src/ 下执行 `pnpm install && pnpm build`，并确保 src/.env 已配置。
 * 启动：pnpm pm2:start（或 pm2 start ecosystem.config.cjs）；查看日志：pm2 logs tesla-insight-api
 */
module.exports = {
  apps: [
    {
      name: 'tesla-insight-api',
      cwd: './apps/api',
      script: 'dist/server.js',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '512M',
      time: true,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
