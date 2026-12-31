import {
  DISPLAY_TIMEZONE,
  type ConnectionStatusResponse,
  type DataQualityCheck,
  type DataQualityField,
  type DataQualityResponse,
  type DataQualityTable,
  type DbConnectionInfo,
  type MapConfigResponse,
  type RedisConnectionInfo,
} from '@tesla-insight/shared';
import { getConfig } from '../../config/env.js';
import { roundTo, toIsoOrNull, toIsoUtc } from '../../common/utils/index.js';
import {
  CACHE_TTL_MS,
  buildCacheKey,
  cached,
  probeRedisCache,
  type CacheOptions,
} from '../../infra/cache/index.js';
import * as settingRepository from './setting.repository.js';

const HISTORY_START = new Date('2000-01-01T00:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

/** 字段缺失率阈值（治理文档 §7.4） */
const FIELD_THRESHOLDS = {
  ratedRange: 50,
  tpms: 10,
  elevation: 20,
} as const;

async function loadDataQuality(carId: number): Promise<DataQualityResponse> {
  const now = new Date();
  const to = new Date(now.getTime() + DAY_MS);

  const [counts, fieldsRow, chargeRows, meta] = await Promise.all([
    settingRepository.selectDataQualityCounts(carId, HISTORY_START, to),
    settingRepository.selectDataQualityFields(carId, HISTORY_START, to),
    settingRepository.selectDataQualityCharges(carId, HISTORY_START, to),
    settingRepository.selectTeslaMateMeta(),
  ]);

  const tables: DataQualityTable[] = [
    { name: 'positions', rowCount: counts?.positions ?? 0 },
    { name: 'drives', rowCount: counts?.drives ?? 0 },
    { name: 'charging_processes', rowCount: counts?.charging_processes ?? 0 },
    { name: 'charges', rowCount: counts?.charges ?? 0 },
    { name: 'states', rowCount: counts?.states ?? 0 },
    { name: 'updates', rowCount: counts?.updates ?? 0 },
    { name: 'addresses', rowCount: counts?.addresses ?? 0 },
    { name: 'geofences', rowCount: counts?.geofences ?? 0 },
    { name: 'tou_rates', rowCount: counts?.tou_rates ?? 0 },
    { name: 'import_runs', rowCount: counts?.import_runs ?? 0 },
  ];

  const total = fieldsRow?.total ?? 0;
  const buildField = (field: string, nonNull: number, thresholdPct: number): DataQualityField => {
    const missingRatePct = total > 0 ? roundTo(((total - nonNull) / total) * 100, 1) : 0;
    return {
      table: 'positions',
      field,
      total,
      nonNull,
      missingRatePct,
      thresholdPct,
      degraded: missingRatePct > thresholdPct,
    };
  };

  const dqFields: DataQualityField[] = [
    buildField(
      'rated_battery_range_km',
      fieldsRow?.rated_range_non_null ?? 0,
      FIELD_THRESHOLDS.ratedRange,
    ),
    buildField('tpms_pressure_*', fieldsRow?.tpms_non_null ?? 0, FIELD_THRESHOLDS.tpms),
    buildField('elevation', fieldsRow?.elevation_non_null ?? 0, FIELD_THRESHOLDS.elevation),
  ];

  const ratedField = dqFields[0];
  const tpmsField = dqFields[1];
  const elevationField = dqFields[2];

  const checks: DataQualityCheck[] = [];

  if (chargeRows.ongoing_processes > 0) {
    checks.push({
      code: 'CHARGE_IN_PROGRESS',
      severity: 'warn',
      title: `${chargeRows.ongoing_processes} 条充电记录缺结束时间`,
      detail: '进行中的充电过程无法计算电量差与完整耗时，充电结束后会自动闭环。',
    });
  }

  if (
    chargeRows.total_processes === 0
      ? chargeRows.total_charges > 0
      : chargeRows.total_charges / chargeRows.total_processes > 500
  ) {
    checks.push({
      code: 'CHARGE_DETAIL_VOLUME',
      severity: 'info',
      title: '充电明细与过程数量差异较大',
      detail: `charges ${chargeRows.total_charges.toLocaleString('en-US')} 条对应 charging_processes ${chargeRows.total_processes} 次，请核对明细归属与导入进度。`,
    });
  }

  if (ratedField?.degraded) {
    checks.push({
      code: 'RANGE_SPARSE',
      severity: 'warn',
      title: '续航字段稀疏',
      detail: `仅 ${roundTo(100 - ratedField.missingRatePct, 1)}% 采样含 rated_battery_range_km，SOH 趋势暂不可用。`,
    });
  }
  if (tpmsField?.degraded) {
    checks.push({
      code: 'TPMS_MISSING',
      severity: 'warn',
      title: '胎压字段大面积缺失',
      detail: `缺失率 ${tpmsField.missingRatePct}%（阈值 ${tpmsField.thresholdPct}%），车辆未上报胎压，胎压模块已隐藏。`,
    });
  }
  if (elevationField?.degraded) {
    checks.push({
      code: 'ELEVATION_GAP',
      severity: 'warn',
      title: '海拔字段缺失偏多',
      detail: `缺失率 ${elevationField.missingRatePct}%（阈值 ${elevationField.thresholdPct}%），爬升/下降可能偏低。`,
    });
  }
  if ((counts?.geofences ?? 0) === 0) {
    checks.push({
      code: 'GEOFENCE_EMPTY',
      severity: 'info',
      title: '地理围栏 0 条',
      detail: '常用地点无法自动命名，行程起终点暂以地址显示。',
    });
  }
  if ((counts?.tou_rates ?? 0) === 0) {
    checks.push({
      code: 'TOU_EMPTY',
      severity: 'info',
      title: '电价表 0 条',
      detail: '费用指标暂不可用，仅展示电量；可在充电记录中手工填写费用。',
    });
  }

  const firstDate = toIsoOrNull(counts?.first_date_utc ?? null);
  const lastDate = toIsoOrNull(counts?.last_date_utc ?? null);
  const dataSpanDays =
    firstDate && lastDate
      ? roundTo(
          Math.max(1, (new Date(lastDate).getTime() - new Date(firstDate).getTime()) / DAY_MS),
          1,
        )
      : null;

  return {
    carId,
    timezone: DISPLAY_TIMEZONE,
    generatedAt: toIsoUtc(now),
    tables,
    fields: dqFields,
    dataStartDate: firstDate,
    dataEndDate: lastDate,
    dataSpanDays,
    checks,
    teslamateVersion: meta?.project_version ?? null,
    extensionVersion: meta ? `rev ${meta.sql_revision}` : null,
  };
}

export async function getDataQuality(
  carId: number,
  options: CacheOptions = {},
): Promise<DataQualityResponse> {
  return cached(
    buildCacheKey('setting', 'data-quality', carId),
    CACHE_TTL_MS.settings,
    options.bypassCache,
    () => loadDataQuality(carId),
  );
}

/** 地图配置：高德 JS API Key 仅来自环境变量，未配置时前端保持离线示意底图（ADR-0011） */
export function getMapConfig(): MapConfigResponse {
  const config = getConfig();
  const amapKey = config.AMAP_WEB_KEY ?? null;
  return {
    provider: amapKey ? 'amap' : 'none',
    amapKey,
    securityCode: config.AMAP_SECURITY_CODE ?? null,
    note: amapKey ? null : 'AMAP_KEY_NOT_CONFIGURED',
  };
}

/* ============================ 连接状态（数据源：PostgreSQL / Redis） ============================ */

function maskHost(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

function shortenPgVersion(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const matched = raw.match(/PostgreSQL\s+([\d.]+)/i);
  if (matched?.[1]) return matched[1];
  return raw.slice(0, 32);
}

async function probePgConnection(
  configured: boolean,
  host: string | null,
  probe: () => Promise<{ version: string } | null>,
): Promise<DbConnectionInfo> {
  if (!configured) {
    return {
      configured: false,
      connected: false,
      host,
      latencyMs: null,
      version: null,
      error: '未配置连接串',
    };
  }
  const startedAt = Date.now();
  try {
    const row = await probe();
    return {
      configured: true,
      connected: true,
      host,
      latencyMs: Date.now() - startedAt,
      version: shortenPgVersion(row?.version),
      error: null,
    };
  } catch {
    return {
      configured: true,
      connected: false,
      host,
      latencyMs: null,
      version: null,
      error: '连接失败',
    };
  }
}

/** 实时连接状态（不缓存）：应用库 / TeslaMate 只读库 / Redis 缓存；仅暴露主机与耗时，不返回凭据 */
export async function getConnectionStatus(): Promise<ConnectionStatusResponse> {
  const config = getConfig();
  const [appDb, teslamateDb, redisProbe] = await Promise.all([
    probePgConnection(Boolean(config.DATABASE_URL), maskHost(config.DATABASE_URL), () =>
      settingRepository.probeAppDb(),
    ),
    probePgConnection(Boolean(config.TESLAMATE_DSN), maskHost(config.TESLAMATE_DSN), () =>
      settingRepository.probeTeslaMateDb(),
    ),
    probeRedisCache(),
  ]);
  const redis: RedisConnectionInfo = {
    configured: redisProbe.configured,
    connected: redisProbe.connected,
    host: redisProbe.host,
    latencyMs: redisProbe.latencyMs,
    driver: redisProbe.connected ? 'redis' : 'memory',
    error: redisProbe.error,
  };
  return {
    generatedAt: toIsoUtc(new Date()),
    appDb,
    teslamateDb,
    redis,
  };
}
