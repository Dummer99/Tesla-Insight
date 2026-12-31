import { Router } from 'express';
import { successResponse } from '../common/http/index.js';
import { alertRoutes } from '../modules/alert/index.js';
import { authRoutes } from '../modules/auth/index.js';
import { batteryRoutes } from '../modules/battery/index.js';
import { carRoutes } from '../modules/car/index.js';
import { channelRoutes } from '../modules/channel/index.js';
import { chargeRoutes } from '../modules/charge/index.js';
import { commandRoutes } from '../modules/command/index.js';
import {
  chargingCostOverrideRoutes,
  chargingCostStatusRoutes,
} from '../modules/charging-cost/index.js';
import { driveRoutes } from '../modules/drive/index.js';
import { locationRoutes } from '../modules/location/index.js';
import { maintenanceRoutes } from '../modules/maintenance/index.js';
import { settingRoutes } from '../modules/setting/index.js';
import { statsRoutes } from '../modules/stats/index.js';
import { syncRoutes } from '../modules/sync/index.js';

/** API 路由总入口（/api/v1） */
export const apiRouter: Router = Router();

apiRouter.get('/health', (req, res) => {
  res.json(
    successResponse(
      {
        status: 'ok',
        uptimeSeconds: Math.floor(process.uptime()),
        time: new Date().toISOString(),
      },
      req.requestId,
    ),
  );
});

apiRouter.use('/cars', carRoutes);
apiRouter.use('/drives', driveRoutes);
apiRouter.use('/charges', chargeRoutes);
apiRouter.use('/charges', chargingCostOverrideRoutes);
apiRouter.use('/charging-cost', chargingCostStatusRoutes);
apiRouter.use('/stats', statsRoutes);
apiRouter.use('/settings', settingRoutes);
apiRouter.use('/battery', batteryRoutes);
apiRouter.use('/location', locationRoutes);
apiRouter.use('/alerts', alertRoutes);
apiRouter.use('/command', commandRoutes);
apiRouter.use('/maintenance', maintenanceRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/channels', channelRoutes);
apiRouter.use('/sync', syncRoutes);
