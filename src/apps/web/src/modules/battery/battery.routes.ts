import type { RouteRecordRaw } from 'vue-router';

export const batteryRoutes: RouteRecordRaw[] = [
  {
    path: '/battery',
    name: 'battery',
    component: () => import('./views/BatteryView.vue'),
    meta: { nav: 'battery' },
  },
];
