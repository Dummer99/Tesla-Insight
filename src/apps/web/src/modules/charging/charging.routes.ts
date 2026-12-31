import type { RouteRecordRaw } from 'vue-router';

export const chargingRoutes: RouteRecordRaw[] = [
  {
    path: '/charging',
    name: 'charging',
    component: () => import('./views/ChargingView.vue'),
    meta: { nav: 'charging' },
  },
  {
    path: '/charging/:id(\\d+)',
    name: 'charge-detail',
    component: () => import('./views/ChargingView.vue'),
    meta: { nav: 'charging' },
  },
];
