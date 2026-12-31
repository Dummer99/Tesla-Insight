import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { useAuthStore } from '../stores/auth.store';
import { batteryRoutes } from '../modules/battery';
import { chargingRoutes } from '../modules/charging';
import { driveRoutes } from '../modules/drives';
import { overviewRoutes } from '../modules/overview';
import { settingsRoutes } from '../modules/settings';
import { statsRoutes } from '../modules/stats';
import { vehicleRoutes } from '../modules/vehicle';

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/LoginView.vue'),
    meta: { public: true, nav: 'login' },
  },
  { path: '/', redirect: '/overview' },
  ...overviewRoutes,
  ...driveRoutes,
  ...chargingRoutes,
  ...batteryRoutes,
  ...vehicleRoutes,
  ...settingsRoutes,
  ...statsRoutes,
  { path: '/:pathMatch(.*)*', redirect: '/overview' },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  await auth.ensureStatus();
  if (!auth.enabled) return true;
  if (to.meta.public) {
    if (to.name === 'login' && auth.authenticated) return { path: '/overview' };
    return true;
  }
  if (!auth.authenticated) {
    return {
      path: '/login',
      query: to.fullPath !== '/' ? { redirect: to.fullPath } : {},
    };
  }
  return true;
});

export default router;
