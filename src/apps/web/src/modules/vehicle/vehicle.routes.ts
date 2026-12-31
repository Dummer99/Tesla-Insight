import type { RouteRecordRaw } from 'vue-router';

export const vehicleRoutes: RouteRecordRaw[] = [
  {
    path: '/vehicle',
    name: 'vehicle',
    component: () => import('./views/VehicleView.vue'),
    meta: { nav: 'vehicle' },
  },
];
