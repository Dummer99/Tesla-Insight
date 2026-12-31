import { logger } from '../../infra/logger/index.js';
import { listCars } from '../car/index.js';
import { recordSyncState } from '../sync/index.js';
import { captureSnapshots } from './battery.service.js';

const SNAPSHOT_JOB_INTERVAL_MS = 10 * 60_000;

/**
 * 电池快照定时任务：进程内每 10 分钟扫描一次已完成充电过程并幂等落 app.battery_snapshots，
 * 保证“每次充电结束自动落一条快照”在服务运行期间持续积累（进程重启后也无需补偿，幂等回填）。
 */
export function startBatterySnapshotJob(): () => void {
  let running = false;

  async function tick(): Promise<void> {
    if (running) return;
    running = true;
    try {
      const { items } = await listCars();
      for (const car of items) {
        const startedAt = Date.now();
        try {
          const result = await captureSnapshots(car.id);
          await recordSyncState({
            task: 'battery_snapshot',
            carId: car.id,
            status: 'success',
            message: `captured ${result.captured} / total ${result.totalSnapshots}`,
            durationMs: Date.now() - startedAt,
          });
          if (result.captured > 0) {
            logger.info(
              { carId: car.id, captured: result.captured, totalSnapshots: result.totalSnapshots },
              'battery snapshots captured',
            );
          }
        } catch (error) {
          await recordSyncState({
            task: 'battery_snapshot',
            carId: car.id,
            status: 'failed',
            message: error instanceof Error ? error.message : 'battery snapshot job failed',
            durationMs: Date.now() - startedAt,
          });
          logger.warn({ err: error, carId: car.id }, 'battery snapshot job failed for car');
        }
      }
    } catch (error) {
      logger.warn({ err: error }, 'battery snapshot job failed');
    } finally {
      running = false;
    }
  }

  const timer = setInterval(() => {
    void tick();
  }, SNAPSHOT_JOB_INTERVAL_MS);
  timer.unref();
  void tick();

  return () => clearInterval(timer);
}
