import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { CarSummary } from '@tesla-insight/shared';
import { getCars } from '../api/car.api';
import { bypassCacheFor } from '../api/http';
import type { DistanceUnit, TemperatureUnit } from '../utils/units';

export type ThemeMode = 'dark' | 'light' | 'system';
export type MapProvider = 'schematic' | 'amap';

interface StoredPrefs {
  theme: ThemeMode;
  distanceUnit: DistanceUnit;
  temperatureUnit: TemperatureUnit;
  carId: number | null;
  mapProvider: MapProvider;
}

const STORAGE_KEY = 'tesla-insight:prefs';

function loadPrefs(): StoredPrefs {
  const defaults: StoredPrefs = {
    theme: 'dark',
    distanceUnit: 'km',
    temperatureUnit: 'C',
    carId: null,
    mapProvider: 'schematic',
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    return {
      theme: parsed.theme === 'light' || parsed.theme === 'system' ? parsed.theme : 'dark',
      distanceUnit: parsed.distanceUnit === 'mi' ? 'mi' : 'km',
      temperatureUnit: parsed.temperatureUnit === 'F' ? 'F' : 'C',
      carId: typeof parsed.carId === 'number' ? parsed.carId : null,
      mapProvider: parsed.mapProvider === 'amap' ? 'amap' : 'schematic',
    };
  } catch {
    return defaults;
  }
}

export const useAppStore = defineStore('app', () => {
  const prefs = loadPrefs();

  const theme = ref<ThemeMode>(prefs.theme);
  const systemPrefersLight = ref(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: light)').matches
      : false,
  );
  const resolvedTheme = computed<'dark' | 'light'>(() =>
    theme.value === 'system' ? (systemPrefersLight.value ? 'light' : 'dark') : theme.value,
  );
  const distanceUnit = ref<DistanceUnit>(prefs.distanceUnit);
  const temperatureUnit = ref<TemperatureUnit>(prefs.temperatureUnit);
  const mapProvider = ref<MapProvider>(prefs.mapProvider);

  const cars = ref<CarSummary[]>([]);
  const carsLoaded = ref(false);
  const carsError = ref<string | null>(null);
  const currentCarId = ref<number | null>(prefs.carId);

  const pageTitle = ref('总览');
  const pageSubtitle = ref('');

  const syncBusy = ref(false);
  /** 每次全局刷新（顶栏同步按钮）自增，页面 watch 后重新拉取数据 */
  const syncTick = ref(0);
  const lastSyncedAt = ref<string | null>(null);

  const currentCar = computed<CarSummary | null>(() => {
    return cars.value.find((car) => car.id === currentCarId.value) ?? cars.value[0] ?? null;
  });

  function persist(): void {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          theme: theme.value,
          distanceUnit: distanceUnit.value,
          temperatureUnit: temperatureUnit.value,
          carId: currentCarId.value,
          mapProvider: mapProvider.value,
        }),
      );
    } catch {
      // 隐私模式下 localStorage 不可用时静默降级
    }
  }

  function applyTheme(): void {
    const mode = resolvedTheme.value;
    document.documentElement.dataset.theme = mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', mode === 'light' ? '#f3f1ed' : '#060607');
  }

  function setTheme(next: ThemeMode): void {
    theme.value = next;
    applyTheme();
    persist();
  }

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', (event) => {
      systemPrefersLight.value = event.matches;
      if (theme.value === 'system') applyTheme();
    });
  }

  function setDistanceUnit(next: DistanceUnit): void {
    distanceUnit.value = next;
    persist();
  }

  function setTemperatureUnit(next: TemperatureUnit): void {
    temperatureUnit.value = next;
    persist();
  }

  function setMapProvider(next: MapProvider): void {
    if (mapProvider.value === next) return;
    mapProvider.value = next;
    persist();
  }

  async function loadCars(force = false): Promise<void> {
    if (carsLoaded.value && !force) return;
    try {
      const result = await getCars();
      cars.value = result.items;
      carsError.value = null;
      if (!result.items.some((car) => car.id === currentCarId.value)) {
        currentCarId.value = result.items[0]?.id ?? null;
        persist();
      }
    } catch (error) {
      carsError.value = error instanceof Error ? error.message : '车辆信息加载失败';
    } finally {
      carsLoaded.value = true;
    }
  }

  function setCurrentCar(carId: number): void {
    if (currentCarId.value === carId) return;
    currentCarId.value = carId;
    persist();
    syncTick.value += 1;
  }

  function setPageHeader(title: string, subtitle: string): void {
    pageTitle.value = title;
    pageSubtitle.value = subtitle;
  }

  function triggerSync(): void {
    if (syncBusy.value) return;
    syncBusy.value = true;
    window.setTimeout(() => {
      syncBusy.value = false;
      bypassCacheFor(3000);
      lastSyncedAt.value = new Date().toISOString();
      syncTick.value += 1;
    }, 700);
  }

  function applyInitialTheme(): void {
    applyTheme();
  }

  return {
    theme,
    resolvedTheme,
    distanceUnit,
    temperatureUnit,
    mapProvider,
    cars,
    carsLoaded,
    carsError,
    currentCarId,
    currentCar,
    pageTitle,
    pageSubtitle,
    syncBusy,
    syncTick,
    lastSyncedAt,
    applyInitialTheme,
    setTheme,
    setDistanceUnit,
    setTemperatureUnit,
    setMapProvider,
    loadCars,
    setCurrentCar,
    setPageHeader,
    triggerSync,
  };
});
