import { logger } from '../../infra/logger/index.js';
import { listCars } from '../car/index.js';
import { recordSyncState } from '../sync/index.js';
import { evaluateAlerts } from './alert.service.js';

const ALERT_JOB_INTERVAL_MS = 15 * 60_000;

/**
 * 告警定时任务：进程内每 15 分钟对全部车辆执行一次规则评估（去重后落 app.alerts，命中通道则推送）。
 * 单条规则/单辆车失败只记日志，不中断其他车辆。
 */
export function startAlertJob(): () => void {
  let running = false;

  async function tick(): Promise<void> {
    if (running) return;
    running = true;
    try {
      const { items } = await listCars();
      for (const car of items) {
        const startedAt = Date.now();
        try {
          const result = await evaluateAlerts(car.id);
          await recordSyncState({
            task: 'alert_eval',
            carId: car.id,
            status: 'success',
            message: `created ${result.created} / triggered ${result.triggered}`,
            durationMs: Date.now() - startedAt,
          });
          if (result.created > 0) {
            logger.info(
              { carId: car.id, created: result.created, triggered: result.triggered },
              'alerts created',
            );
          }
        } catch (error) {
          await recordSyncState({
            task: 'alert_eval',
            carId: car.id,
            status: 'failed',
            message: error instanceof Error ? error.message : 'alert evaluation failed',
            durationMs: Date.now() - startedAt,
          });
          logger.warn({ err: error, carId: car.id }, 'alert evaluation failed');
        }
      }
    } catch (error) {
      logger.warn({ err: error }, 'alert job failed');
    } finally {
      running = false;
    }
  }

  const timer = setInterval(() => {
    void tick();
  }, ALERT_JOB_INTERVAL_MS);
  timer.unref();
  void tick();

  return () => clearInterval(timer);
}
