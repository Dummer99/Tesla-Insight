import { getConfig } from '../../config/env.js';
import { logger } from '../../infra/logger/index.js';
import { listCars } from '../car/index.js';
import { refreshMaterializedViews } from './sync.service.js';

/**
 * 物化快照定时刷新任务（ADR-0015）：按 SYNC_REFRESH_INTERVAL_MINUTES（默认 15 分钟）
 * 对全部车辆重建 app.mv_daily_stats / app.mv_hourly_stats；单车辆失败只记日志与 sync_state。
 */
export function startSyncJob(): () => void {
  const intervalMs = getConfig().SYNC_REFRESH_INTERVAL_MINUTES * 60_000;
  let running = false;

  async function tick(): Promise<void> {
    if (running) return;
    running = true;
    try {
      const { items } = await listCars();
      for (const car of items) {
        try {
          const result = await refreshMaterializedViews(car.id);
          logger.info(
            { carId: car.id, dailyRows: result.dailyRows, hourlyRows: result.hourlyRows },
            'materialized snapshot refreshed',
          );
        } catch (error) {
          logger.warn({ err: error, carId: car.id }, 'materialized snapshot refresh failed');
        }
      }
    } catch (error) {
      logger.warn({ err: error }, 'sync job failed');
    } finally {
      running = false;
    }
  }

  const timer = setInterval(() => {
    void tick();
  }, intervalMs);
  timer.unref();
  void tick();

  return () => clearInterval(timer);
}
