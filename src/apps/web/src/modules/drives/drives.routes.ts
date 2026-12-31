import type { RouteRecordRaw } from 'vue-router';

export const driveRoutes: RouteRecordRaw[] = [
  {
    path: '/drives',
    name: 'drives',
    component: () => import('./views/DrivesView.vue'),
    meta: { nav: 'drives' },
  },
  {
    path: '/drives/:id(\\d+)',
    name: 'drive-detail',
    component: () => import('./views/DrivesView.vue'),
    meta: { nav: 'drives' },
  },
];
