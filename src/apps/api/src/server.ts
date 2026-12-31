import { createApp } from './app.js';
import { getConfig } from './config/env.js';
import { closeRedisCache } from './infra/cache/index.js';
import { isAuthEnabled } from './modules/auth/index.js';
import { startAlertJob } from './modules/alert/index.js';
import { startBatterySnapshotJob } from './modules/battery/index.js';
import { startSyncJob } from './modules/sync/index.js';
import { disconnectPrisma } from './infra/prisma/index.js';
import { logger } from './infra/logger/index.js';
import { closeTeslaMatePools } from './infra/teslamate/index.js';

const config = getConfig();
if (config.NODE_ENV === 'production' && !isAuthEnabled()) {
  logger.warn(
    '生产环境未启用登录（AUTH_USERNAME / AUTH_PASSWORD_HASH / AUTH_SESSION_SECRET 未配置），当前为本地单用户模式；公网暴露前请先配置登录鉴权',
  );
}
const app = createApp();
const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT, env: config.NODE_ENV }, 'tesla-insight api listening');
});
const stopBatterySnapshotJob = startBatterySnapshotJob();
const stopAlertJob = startAlertJob();
const stopSyncJob = startSyncJob();

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'shutting down');
  stopBatterySnapshotJob();
  stopAlertJob();
  stopSyncJob();
  server.close(() => {
    void Promise.allSettled([closeTeslaMatePools(), disconnectPrisma(), closeRedisCache()]).then(
      () => {
        process.exit(0);
      },
    );
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
