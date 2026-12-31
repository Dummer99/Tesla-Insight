import { computed, ref, type ComputedRef, type Ref } from 'vue';
import type { MapConfigResponse } from '@tesla-insight/shared';
import { getMapConfig } from '../api/map.api';

const FALLBACK_CONFIG: MapConfigResponse = {
  provider: 'none',
  amapKey: null,
  securityCode: null,
  note: 'AMAP_KEY_NOT_CONFIGURED',
};

const config = ref<MapConfigResponse | null>(null);
let pending: Promise<void> | null = null;

export interface MapConfigState {
  config: Ref<MapConfigResponse | null>;
  /** 已配置高德 Web Key（AMAP_WEB_KEY）时为 true；否则保持离线示意底图 */
  amapAvailable: ComputedRef<boolean>;
  load: (force?: boolean) => Promise<void>;
}

/** 模块级单例：地图配置只请求一次，所有地图组件共享（默认不发任何外部请求） */
export function useMapConfig(): MapConfigState {
  async function load(force = false): Promise<void> {
    if (!force && config.value) return;
    if (!force && pending) return pending;
    pending = getMapConfig()
      .then((result) => {
        config.value = result;
      })
      .catch(() => {
        config.value = FALLBACK_CONFIG;
      })
      .finally(() => {
        pending = null;
      });
    await pending;
  }

  const amapAvailable = computed(() => Boolean(config.value?.amapKey));
  return { config, amapAvailable, load };
}
