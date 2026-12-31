// E2E 用模拟 API + 静态前端托管（scripts/e2e/run-e2e.mjs 使用；不连接真实数据库/外部服务）
import { existsSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const nowIso = () => new Date().toISOString();
const car = {
  id: 1,
  name: 'Model 3',
  model: '3',
  marketingName: 'RWD',
  trimBadging: '50',
  vinMasked: 'DEMO***',
  displayPriority: 1,
  odometerKm: 19840,
  usableKwhNew: 58,
  dataStartDate: '2026-12-17T01:04:37.000Z',
  dataEndDate: '2026-12-30T02:52:13.000Z',
  positionCount: 240518,
  driveCount: 65,
  chargeCount: 5,
};

const latestPosition = {
  date: '2026-12-30T02:52:13.000Z',
  latitude: 34.2528,
  longitude: 120.1651,
  speedKmh: 0,
  powerKw: 0,
  batteryLevel: 100,
  usableBatteryLevel: 100,
  ratedRangeKm: 458.7,
  idealRangeKm: 469,
  estRangeKm: 455.2,
  odometerKm: 19840,
  outsideTempC: 8.5,
  insideTempC: 12.3,
  elevationM: 412,
  isClimateOn: false,
};

const status = {
  carId: 1,
  fetchedAt: nowIso(),
  upstreamAvailable: false,
  stale: true,
  upstream: null,
  latestPosition,
  latestUpdateVersion: '2026.26.30',
  car,
};

const driveItem = (over) => ({
  id: 1,
  carId: 1,
  startDate: '2026-12-29T16:28:00.000Z',
  endDate: '2026-12-29T16:42:00.000Z',
  distanceKm: 4.3,
  durationMin: 14,
  speedMaxKmh: 77,
  powerMaxKw: 84,
  powerMinKw: -31,
  startKm: 19835.7,
  endKm: 19840,
  startAddress: '示范路',
  endAddress: '示例东街',
  ascentM: 22,
  descentM: 18,
  energyKwh: 0.71,
  consumptionWhKm: 165,
  tags: [],
  note: null,
  ...over,
});

const drives = [
  driveItem({ id: 1 }),
  driveItem({
    id: 2,
    startDate: '2026-12-29T15:38:00.000Z',
    endDate: '2026-12-29T15:59:00.000Z',
    distanceKm: 8.4,
    durationMin: 21,
    speedMaxKmh: 105,
    startAddress: '示范路',
    endAddress: '示范路',
    energyKwh: 1.43,
    consumptionWhKm: 170,
  }),
  driveItem({
    id: 3,
    startDate: '2026-12-29T03:40:00.000Z',
    endDate: '2026-12-29T03:42:00.000Z',
    distanceKm: 0.2,
    durationMin: 2,
    speedMaxKmh: 23,
    startAddress: '示范路',
    endAddress: '示范路',
    energyKwh: 0.03,
    consumptionWhKm: 150,
  }),
  driveItem({
    id: 4,
    startDate: '2026-12-29T03:03:00.000Z',
    endDate: '2026-12-29T03:25:00.000Z',
    distanceKm: 9.5,
    durationMin: 22,
    speedMaxKmh: 84,
    startAddress: '示范北路',
    endAddress: '示范路',
    energyKwh: 1.16,
    consumptionWhKm: 122,
  }),
  driveItem({
    id: 5,
    startDate: '2026-12-29T01:49:00.000Z',
    endDate: '2026-12-29T02:18:00.000Z',
    distanceKm: 11.4,
    durationMin: 29,
    speedMaxKmh: 82,
    startAddress: '示例东街',
    endAddress: '示范北路',
    energyKwh: 1.69,
    consumptionWhKm: 148,
  }),
  driveItem({
    id: 6,
    startDate: '2026-12-28T16:17:00.000Z',
    endDate: '2026-12-28T16:31:00.000Z',
    distanceKm: 4.4,
    durationMin: 14,
    speedMaxKmh: 72,
    startAddress: '示范路',
    endAddress: '示例东街',
    energyKwh: 0.8,
    consumptionWhKm: 182,
  }),
  driveItem({
    id: 7,
    startDate: '2026-12-28T15:40:00.000Z',
    endDate: '2026-12-28T16:01:00.000Z',
    distanceKm: 8.3,
    durationMin: 21,
    speedMaxKmh: 100,
    startAddress: '示范路',
    endAddress: '示范路',
    energyKwh: 1.68,
    consumptionWhKm: 202,
  }),
  driveItem({
    id: 8,
    startDate: '2026-12-28T04:00:00.000Z',
    endDate: '2026-12-28T04:02:00.000Z',
    distanceKm: 0.3,
    durationMin: 2,
    speedMaxKmh: 14,
    startAddress: '示范路',
    endAddress: '示范路',
    energyKwh: 0.07,
    consumptionWhKm: 233,
  }),
];

function buildDriveDetail(id) {
  const item = drives.find((d) => d.id === id) ?? drives[0];
  const n = 64;
  const series = [];
  const track = [];
  for (let i = 0; i < n; i += 1) {
    const frac = i / (n - 1);
    const speed = Math.round(Math.max(0, Math.sin(frac * Math.PI) * 72 + Math.sin(frac * 9) * 8));
    const power = Math.round(-(8 + Math.sin(frac * Math.PI) * 45) + Math.cos(frac * 6) * 6);
    series.push({
      tSec: Math.round(frac * 840),
      speedKmh: speed,
      powerKw: power,
      batteryLevel: Math.round(93 - frac * 3),
      elevationM: Math.round(412 + Math.sin(frac * Math.PI * 2) * 14 + frac * 20),
    });
  }
  for (let i = 0; i < 48; i += 1) {
    const frac = i / 47;
    track.push({
      tSec: Math.round(frac * 840),
      latitude: 34.2505 + Math.sin(frac * Math.PI * 2.2) * 0.006 + frac * 0.004,
      longitude: 120.1605 + Math.sin(frac * Math.PI * 1.6) * 0.008 + frac * 0.002,
      speedKmh: series[Math.min(n - 1, Math.round(frac * (n - 1)))]?.speedKmh ?? 0,
      powerKw: -20,
      elevationM: 420,
    });
  }
  return {
    ...item,
    startBatteryLevel: 93,
    endBatteryLevel: 90,
    usableBatteryStartPct: 93,
    usableBatteryEndPct: 90,
    outsideTempAvgC: 8.2,
    insideTempAvgC: 21.5,
    climateUsed: true,
    startRatedRangeKm: 430.2,
    endRatedRangeKm: 426.1,
    series,
    track,
    trackPointCount: 148,
    sampled: false,
    metrics: {
      metricId: 'energy.display',
      consumptionWhKm: 165,
      tripKwh: { metricId: 'energy.trip_kwh', value: 0.71, estimated: false },
      displayWhKm: 168.2,
      regenRatioPct: 18.4,
      climateSharePct: 22.1,
    },
    driving: {
      metricId: 'driving.score',
      score: 82,
      hardAccelCount: 2,
      hardBrakeCount: 1,
      overspeedRatioPct: 0,
      idleRatioPct: 12.3,
      overspeedSec: 0,
      idleSec: 30,
      movingSec: 240,
      events: [
        {
          kind: 'accel',
          tSec: 120,
          latitude: 34.2508,
          longitude: 120.1612,
          speedKmh: 40,
          accelG: 0.42,
        },
      ],
    },
    timezone: 'Asia/Shanghai',
  };
}

const overrides = new Map();

function costFor(id, baseAmount) {
  const ov = overrides.get(id);
  if (ov) return { amountYuan: ov.totalCost, source: 'override', reason: null };
  if (baseAmount !== null && baseAmount !== undefined) {
    return { amountYuan: baseAmount, source: 'teslamate', reason: null };
  }
  return { amountYuan: null, source: null, reason: 'RATE_NOT_CONFIGURED' };
}

const chargeBase = [
  {
    id: 4,
    startDate: '2026-12-29T17:47:00.000Z',
    endDate: '2026-12-29T18:49:00.000Z',
    isOngoing: false,
    chargeType: 'ac',
    energyAddedKwh: 6.36,
    energyUsedKwh: 6.58,
    durationMin: 62,
    startBatteryLevel: 90,
    endBatteryLevel: 100,
    peakPowerKw: 6,
    avgPowerKw: 6.2,
    lossRatePct: 3.4,
    addressLabel: '示例东街',
    baseCost: null,
    startRatedRangeKm: 412.8,
    endRatedRangeKm: 458.7,
    upcoming: false,
  },
  {
    id: 2,
    startDate: '2026-12-20T02:41:00.000Z',
    endDate: '2026-12-20T03:38:00.000Z',
    isOngoing: false,
    chargeType: 'dc',
    energyAddedKwh: 52.74,
    energyUsedKwh: 56.05,
    durationMin: 57,
    startBatteryLevel: 15,
    endBatteryLevel: 100,
    peakPowerKw: 177,
    avgPowerKw: 55.5,
    lossRatePct: 5.9,
    addressLabel: '会展大道',
    baseCost: null,
    startRatedRangeKm: 68.8,
    endRatedRangeKm: 458.7,
    upcoming: false,
  },
  {
    id: 3,
    startDate: '2026-12-27T16:30:00.000Z',
    endDate: '2026-12-27T22:12:00.000Z',
    isOngoing: false,
    chargeType: 'ac',
    energyAddedKwh: 38.92,
    energyUsedKwh: 40.8,
    durationMin: 342,
    startBatteryLevel: 38,
    endBatteryLevel: 100,
    peakPowerKw: 7,
    avgPowerKw: 6.8,
    lossRatePct: 4.6,
    addressLabel: '示例东街',
    baseCost: null,
    startRatedRangeKm: 174.3,
    endRatedRangeKm: 458.7,
    upcoming: false,
  },
  {
    id: 1,
    startDate: '2026-12-23T16:47:00.000Z',
    endDate: '2026-12-23T21:15:00.000Z',
    isOngoing: false,
    chargeType: 'ac',
    energyAddedKwh: 30.88,
    energyUsedKwh: 32.2,
    durationMin: 268,
    startBatteryLevel: 45,
    endBatteryLevel: 94,
    peakPowerKw: 7,
    avgPowerKw: 6.9,
    lossRatePct: 4.1,
    addressLabel: '示例东街',
    baseCost: null,
    startRatedRangeKm: 206.4,
    endRatedRangeKm: 431.2,
    upcoming: false,
  },
  {
    id: 5,
    startDate: '2026-12-29T16:45:00.000Z',
    endDate: null,
    isOngoing: true,
    chargeType: 'unknown',
    energyAddedKwh: null,
    energyUsedKwh: null,
    durationMin: 367,
    startBatteryLevel: null,
    endBatteryLevel: null,
    peakPowerKw: null,
    avgPowerKw: null,
    lossRatePct: null,
    addressLabel: null,
    baseCost: null,
    startRatedRangeKm: null,
    endRatedRangeKm: null,
    upcoming: true,
  },
];

function chargeListItem(c) {
  return {
    id: c.id,
    carId: 1,
    startDate: c.startDate,
    endDate: c.endDate,
    isOngoing: c.isOngoing,
    chargeType: c.chargeType,
    energyAddedKwh: c.energyAddedKwh,
    energyUsedKwh: c.energyUsedKwh,
    durationMin: c.durationMin,
    startBatteryLevel: c.startBatteryLevel,
    endBatteryLevel: c.endBatteryLevel,
    peakPowerKw: c.peakPowerKw,
    avgPowerKw: c.avgPowerKw,
    lossRatePct: c.lossRatePct,
    addressLabel: c.addressLabel,
    cost: costFor(c.id, c.baseCost),
  };
}

function chargeDetail(id) {
  const c = chargeBase.find((x) => x.id === id) ?? chargeBase[0];
  const samples = [];
  if (!c.upcoming) {
    const total = 48;
    for (let i = 0; i < total; i += 1) {
      const frac = i / (total - 1);
      let power;
      if (c.chargeType === 'dc') {
        power = Math.round(
          Math.max(0, 175 * Math.exp(-Math.pow((frac - 0.14) * 3.4, 2)) + 30 * (1 - frac)),
        );
      } else {
        power = Math.round(30 + Math.sin(frac * Math.PI) * 35);
      }
      samples.push({
        tSec: Math.round(frac * (c.durationMin ?? 60) * 60),
        powerKw: Math.max(0, power),
        batteryLevel: Math.round(
          (c.startBatteryLevel ?? 0) +
            frac * ((c.endBatteryLevel ?? 100) - (c.startBatteryLevel ?? 0)),
        ),
        voltageV: c.chargeType === 'dc' ? 380 : 226,
        currentA: power * 3,
        phases: c.chargeType === 'dc' ? null : 1,
        energyAddedKwh: frac * (c.energyAddedKwh ?? 0),
        outsideTempC: 8.5,
        batteryHeaterOn: false,
      });
    }
  }
  const ov = overrides.get(id);
  return {
    ...chargeListItem(c),
    outsideTempAvgC: 8.5,
    startRatedRangeKm: c.startRatedRangeKm,
    endRatedRangeKm: c.endRatedRangeKm,
    costNote: ov?.note ?? null,
    costUnitPrice: ov?.unitPrice ?? null,
    touBreakdown: null,
    sessionFeeYuan: null,
    samples,
    sampleCount: samples.length,
    timezone: 'Asia/Shanghai',
  };
}

const overview = {
  carId: 1,
  timezone: 'Asia/Shanghai',
  generatedAt: nowIso(),
  today: { km: 4.3, trips: 1, minutes: 14, chargedKwh: 6.36, chargeCount: 1, costYuan: null },
  last7d: { km: 246.8, trips: 30 },
  last14d: {
    km: 587.6,
    trips: 65,
    hours: 28.3,
    energyKwh: 100.41,
    avgConsumptionWhKm: 170.9,
    avgSpeedKmh: 21.7,
    ascentM: 3488,
    descentM: 3608,
  },
  daily: [
    { day: '2026-12-24', km: 33.4 },
    { day: '2026-12-25', km: 38.9 },
    { day: '2026-12-26', km: 48.5 },
    { day: '2026-12-27', km: 52.7 },
    { day: '2026-12-28', km: 34.9 },
    { day: '2026-12-29', km: 34.1 },
    { day: '2026-12-30', km: 4.3 },
  ],
  recentDrives: [
    driveItem({ id: 1 }),
    driveItem({
      id: 2,
      startDate: '2026-12-29T15:38:00.000Z',
      endDate: '2026-12-29T15:59:00.000Z',
      distanceKm: 8.4,
      durationMin: 21,
      speedMaxKmh: 105,
      startAddress: '示范路',
      endAddress: '示范路',
      energyKwh: 1.43,
      consumptionWhKm: 170,
    }),
    driveItem({
      id: 4,
      startDate: '2026-12-29T03:03:00.000Z',
      endDate: '2026-12-29T03:25:00.000Z',
      distanceKm: 9.5,
      durationMin: 22,
      speedMaxKmh: 84,
      startAddress: '示范北路',
      endAddress: '示范路',
      energyKwh: 1.16,
      consumptionWhKm: 122,
    }),
  ],
  recentCharge: chargeListItem(chargeBase[0]),
  statusTimeline: [
    { kind: 'offline', startMinute: 0, endMinute: 20 },
    { kind: 'online', startMinute: 20, endMinute: 95 },
    { kind: 'drive', startMinute: 95, endMinute: 110 },
    { kind: 'online', startMinute: 110, endMinute: 180 },
    { kind: 'charge', startMinute: 180, endMinute: 300 },
    { kind: 'online', startMinute: 300, endMinute: 420 },
    { kind: 'offline', startMinute: 420, endMinute: 610 },
    { kind: 'online', startMinute: 610, endMinute: 770 },
    { kind: 'drive', startMinute: 770, endMinute: 800 },
    { kind: 'online', startMinute: 800, endMinute: 1010 },
    { kind: 'offline', startMinute: 1010, endMinute: 1440 },
  ],
  alerts: [
    { code: 'CHARGE_IN_PROGRESS', severity: 'warn', text: '1 条充电记录未闭环' },
    { code: 'RATE_NOT_CONFIGURED', severity: 'warn', text: '分时电价未配置' },
    { code: 'SOH_NOT_READY', severity: 'info', text: 'SOH 样本不足，电池健康将在阶段二期开启' },
  ],
};

const dataQuality = {
  carId: 1,
  timezone: 'Asia/Shanghai',
  generatedAt: nowIso(),
  tables: [
    { name: 'positions', rowCount: 240518 },
    { name: 'drives', rowCount: 65 },
    { name: 'charging_processes', rowCount: 5 },
    { name: 'charges', rowCount: 2599 },
    { name: 'states', rowCount: 95 },
    { name: 'updates', rowCount: 2 },
    { name: 'addresses', rowCount: 32 },
    { name: 'geofences', rowCount: 0 },
    { name: 'tou_rates', rowCount: 0 },
    { name: 'import_runs', rowCount: 0 },
  ],
  fields: [
    {
      table: 'positions',
      field: 'rated_battery_range_km',
      total: 240518,
      nonNull: 6986,
      missingRatePct: 97.1,
      thresholdPct: 50,
      degraded: true,
    },
    {
      table: 'positions',
      field: 'tpms_pressure_*',
      total: 240518,
      nonNull: 6986,
      missingRatePct: 97.1,
      thresholdPct: 10,
      degraded: true,
    },
    {
      table: 'positions',
      field: 'elevation',
      total: 240518,
      nonNull: 233532,
      missingRatePct: 2.9,
      thresholdPct: 20,
      degraded: false,
    },
  ],
  dataStartDate: '2026-12-17T01:04:37.000Z',
  dataEndDate: '2026-12-30T02:52:13.000Z',
  dataSpanDays: 13.1,
  checks: [
    {
      code: 'CHARGE_IN_PROGRESS',
      severity: 'warn',
      title: '1 条充电记录缺结束时间',
      detail: '进行中的充电过程无法计算电量差与完整耗时，充电结束后会自动闭环。',
    },
    {
      code: 'CHARGE_DETAIL_VOLUME',
      severity: 'info',
      title: '充电明细与过程数量差异较大',
      detail: 'charges 2,599 条对应 charging_processes 5 次，请核对明细归属与导入进度。',
    },
    {
      code: 'RANGE_SPARSE',
      severity: 'warn',
      title: '续航字段稀疏',
      detail: '仅 2.9% 采样含 rated_battery_range_km，SOH 趋势暂不可用。',
    },
    {
      code: 'TPMS_MISSING',
      severity: 'warn',
      title: '胎压字段大面积缺失',
      detail: '缺失率 97.1%（阈值 10%），车辆未上报胎压，胎压模块已隐藏。',
    },
    {
      code: 'GEOFENCE_EMPTY',
      severity: 'info',
      title: '地理围栏 0 条',
      detail: '常用地点无法自动命名，行程起终点暂以地址显示。',
    },
    {
      code: 'TOU_EMPTY',
      severity: 'info',
      title: '电价表 0 条',
      detail: '费用指标暂不可用，仅展示电量；可在充电记录中手工填写费用。',
    },
  ],
  teslamateVersion: 'v1.14.0',
  extensionVersion: 'rev 14',
};

function send(res, statusCode, payload) {
  res.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}
const ok = (res, data) => send(res, 200, { code: 0, message: 'ok', data, requestId: 'mock' });
const fail = (res, statusCode, code, message) =>
  send(res, statusCode, { code, message, details: {}, requestId: 'mock' });

const MOCK_DIST = resolve(fileURLToPath(new URL('../../apps/web/dist', import.meta.url)));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

function buildStatsReport(period) {
  const isYear = period === 'year';
  const isMonth = period === 'month';
  const label = isYear ? '2026 年' : isMonth ? '2026 年 12 月' : '2026-12-28 ~ 2027-01-03';
  const key = isYear ? '2026' : isMonth ? '2026-12' : '2026-12-28';
  const from = isYear
    ? '2025-12-31T16:00:00.000Z'
    : isMonth
      ? '2026-11-30T16:00:00.000Z'
      : '2026-12-27T16:00:00.000Z';
  const to = isYear || isMonth ? '2026-12-31T16:00:00.000Z' : '2027-01-03T16:00:00.000Z';
  const drive = {
    km: 637.2,
    trips: 72,
    minutes: 1856,
    energyKwh: 108.42,
    avgConsumptionWhKm: 170.1,
    avgSpeedKmh: 20.6,
    ascentM: 3763,
    descentM: 3883,
    avgOutsideTempC: 3.2,
  };
  return {
    carId: 1,
    timezone: 'Asia/Shanghai',
    generatedAt: nowIso(),
    period: { kind: period, key, label, from, to },
    previousPeriod: {
      kind: period,
      key: 'prev',
      label: '上期',
      from: '2025-01-01T00:00:00.000Z',
      to: '2025-02-01T00:00:00.000Z',
    },
    drive,
    previousDrive: { ...drive, km: 610.2, trips: 70 },
    compare: { kmPct: 4.4, tripsPct: 2.9, energyPct: 1.8, consumptionPct: -0.6 },
    charge: { count: 5, energyAddedKwh: 128.9, dcCount: 1 },
    previousCharge: { count: 4, energyAddedKwh: 110.2, dcCount: 1 },
    cost: {
      metricId: 'cost.per_km',
      totalCostYuan: 67.96,
      pricedCharges: 5,
      unpricedCharges: 0,
      costPerKm: 0.11,
      note: null,
    },
    fuelEquivalent: {
      metricId: 'cost.fuel_equivalent',
      fuelCostYuan: 372.76,
      electricityCostYuan: 67.96,
      savingYuan: 304.8,
      fuelConsumptionLPer100Km: 7.5,
      fuelPriceYuanPerL: 7.8,
      note: null,
    },
    carbon: { metricId: 'carbon.saved', kg: 122.3 },
    state: {
      metricId: 'state.online_rate',
      onlineRatePct: 18.9,
      onlineHours: 62.2,
      idleHours: 266,
      asleepHours: 0,
      note: 'ASLEEP_APPROX_OFFLINE',
    },
    tempConsumption: {
      metricId: 'energy.consumption',
      buckets: [
        {
          bucket: '0_10',
          trips: 60,
          totalKm: 547.1,
          totalEnergyKwh: 92.66,
          consumptionWhKm: 169.4,
        },
        { bucket: 'lt0', trips: 10, totalKm: 89.9, totalEnergyKwh: 15.56, consumptionWhKm: 173 },
      ],
      tripsExcluded: 2,
    },
    ranked: [
      {
        driveId: 1,
        role: 'best',
        startDate: '2026-12-29T16:28:00.000Z',
        distanceKm: 4.3,
        durationMin: 14,
        consumptionWhKm: 165,
        startAddress: '示范路',
        endAddress: '示例东街',
      },
      {
        driveId: 4,
        role: 'worst',
        startDate: '2026-12-29T03:03:00.000Z',
        distanceKm: 9.5,
        durationMin: 22,
        consumptionWhKm: 202,
        startAddress: '示范北路',
        endAddress: '示范路',
      },
    ],
  };
}

function buildStatsTrend(granularity) {
  let points;
  if (granularity === 'month') {
    points = Array.from({ length: 12 }, (_, index) => {
      const bucket = `2026-${String(index + 1).padStart(2, '0')}`;
      return index === 11
        ? { bucket, km: 637.2, energyKwh: 108.42, consumptionWhKm: 170.1, avgTempC: 3.2 }
        : { bucket, km: 0, energyKwh: null, consumptionWhKm: null, avgTempC: null };
    });
  } else if (granularity === 'week') {
    points = [
      { bucket: '2026-12-14', km: 228.3, energyKwh: 39.7, consumptionWhKm: 173.8, avgTempC: 4.1 },
      { bucket: '2026-12-21', km: 278, energyKwh: 47.7, consumptionWhKm: 171.5, avgTempC: 3.4 },
      { bucket: '2026-12-28', km: 131, energyKwh: 21.1, consumptionWhKm: 161, avgTempC: 2.2 },
    ];
  } else {
    points = [
      { bucket: '2026-12-24', km: 33.4, energyKwh: 5.6, consumptionWhKm: 168, avgTempC: 4 },
      { bucket: '2026-12-25', km: 38.9, energyKwh: 6.7, consumptionWhKm: 172, avgTempC: 3 },
      { bucket: '2026-12-26', km: 48.5, energyKwh: 8.4, consumptionWhKm: 173, avgTempC: 3 },
      { bucket: '2026-12-27', km: 52.7, energyKwh: 9.1, consumptionWhKm: 173, avgTempC: 2 },
      { bucket: '2026-12-28', km: 34.9, energyKwh: 5.9, consumptionWhKm: 169, avgTempC: 2 },
      { bucket: '2026-12-29', km: 34.1, energyKwh: 5.8, consumptionWhKm: 170, avgTempC: 1 },
      { bucket: '2026-12-30', km: 4.3, energyKwh: 0.7, consumptionWhKm: 165, avgTempC: 0 },
    ];
  }
  return {
    carId: 1,
    timezone: 'Asia/Shanghai',
    granularity,
    from: '2026-12-01T00:00:00.000Z',
    to: '2026-12-31T16:00:00.000Z',
    points,
  };
}

const chargeAnalysis = {
  carId: 1,
  from: '2026-10-01T00:00:00.000Z',
  to: '2026-12-31T00:00:00.000Z',
  timezone: 'Asia/Shanghai',
  summary: {
    chargeCount: 5,
    totalEnergyKwh: 128.9,
    totalDurationMin: 729,
    avgEnergyKwh: 25.78,
    dc: { count: 1, energyKwh: 52.74, countSharePct: 20, energySharePct: 40.9 },
    ac: { count: 4, energyKwh: 76.16, countSharePct: 80, energySharePct: 59.1 },
    unknownCount: 0,
  },
  stations: [
    {
      addressId: 1,
      label: '示例东街',
      city: '城北区',
      county: null,
      chargeCount: 4,
      energyKwh: 76.16,
      lastChargeDate: '2026-12-30T01:47:00.000Z',
    },
    {
      addressId: 2,
      label: '会展大道',
      city: '滨江区',
      county: null,
      chargeCount: 1,
      energyKwh: 52.74,
      lastChargeDate: '2026-12-20T10:41:00.000Z',
    },
  ],
  stationCount: 2,
  hourly: Array.from({ length: 24 }, (_, hour) => {
    if (hour === 8) return { hour, count: 3, energyKwh: 69.8 };
    if (hour === 9) return { hour, count: 1, energyKwh: 6.36 };
    if (hour === 18) return { hour, count: 1, energyKwh: 52.74 };
    return { hour, count: 0, energyKwh: 0 };
  }),
  peakHour: 8,
};

const batteryOverview = {
  carId: 1,
  timezone: 'Asia/Shanghai',
  generatedAt: nowIso(),
  captured: { newSnapshots: 0, totalSnapshots: 4 },
  profile: { nominalRatedRangeKm: 469, usableKwhNew: 58, note: null, updatedAt: null },
  soh: {
    metricId: 'battery.soh',
    value: 97.8,
    nominalRangeKm: 469,
    nominalSource: 'profile',
    latestRatedRangeKm: 458.7,
    sampleCount: 4,
    minSamples: 5,
    dataReady: false,
    reason: 'DATA_NOT_READY',
    series: [
      { capturedAt: '2026-12-20T03:38:00.000Z', soc: 100, ratedRangeKm: 458.7, sohPct: 97.8 },
    ],
  },
  capacity: {
    metricId: 'battery.capacity_est',
    latestKwh: 62.8,
    averageKwh: 62.6,
    samples: [
      {
        chargingProcessId: 4,
        endedAt: '2026-12-30T02:49:00.000Z',
        addedKwh: 6.36,
        deltaSocPct: 10,
        capacityKwh: 63.6,
      },
    ],
  },
  rangeAchievement: {
    metricId: 'battery.range_achievement',
    value: 0.73,
    actualKm: 636.9,
    ratedDropKm: 871.5,
    tripsUsed: 69,
    tripsExcluded: 3,
  },
  habits: {
    totalCharges: 5,
    completedCharges: 4,
    ongoingCharges: 1,
    dcCount: 1,
    acCount: 3,
    avgDurationMin: 182,
    fullChargeCount: 3,
    lowSocCount: 1,
    outsideTempAvgC: 6.1,
  },
  habitScore: {
    metricId: 'charging.habit_score',
    value: 85,
    lowSocRatioPct: 25,
    dcRatioPct: 25,
    note: null,
  },
};

const stayClusters = [
  {
    id: 'stay-3',
    label: '示范路',
    name: '示范路',
    latitude: 34.23034,
    longitude: 108.827262,
    radiusM: 120,
    visits: 27,
    dwellMin: 10666,
    addressIds: [3],
    addressCount: 1,
    city: '高新区',
    county: '高新区',
    geofenceId: null,
    geofenceName: null,
    isNamed: false,
  },
  {
    id: 'stay-1',
    label: '示例东街',
    name: '示例东街',
    latitude: 34.253648,
    longitude: 120.165182,
    radiusM: 120,
    visits: 10,
    dwellMin: 4898,
    addressIds: [1],
    addressCount: 1,
    city: '城北区',
    county: '城北区',
    geofenceId: null,
    geofenceName: null,
    isNamed: false,
  },
];

const geofences = [
  {
    id: 1,
    name: '家充',
    latitude: 34.253648,
    longitude: 120.165182,
    radiusM: 300,
    costPerUnit: null,
    sessionFee: 2,
    billingType: 'per_kwh',
    ruleCount: 0,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
];
const touRates = [
  {
    id: 1,
    geofenceId: null,
    geofenceName: null,
    hourStart: 0,
    hourEnd: 8,
    rate: 0.32,
    weekdayMask: 127,
    applyToDc: true,
    label: '谷',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    id: 2,
    geofenceId: null,
    geofenceName: null,
    hourStart: 8,
    hourEnd: 18,
    rate: 0.58,
    weekdayMask: 127,
    applyToDc: true,
    label: '平',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    id: 3,
    geofenceId: null,
    geofenceName: null,
    hourStart: 18,
    hourEnd: 24,
    rate: 0.92,
    weekdayMask: 127,
    applyToDc: true,
    label: '峰',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  },
];

const syncItems = [
  {
    key: 'mv_refresh:1',
    task: 'mv_refresh',
    carId: 1,
    status: 'success',
    message: 'daily 14 · hourly 96',
    durationMs: 210,
    lastSuccessAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    key: 'battery_snapshot:1',
    task: 'battery_snapshot',
    carId: 1,
    status: 'success',
    message: 'captured 0 / total 4',
    durationMs: 35,
    lastSuccessAt: nowIso(),
    updatedAt: nowIso(),
  },
  {
    key: 'alert_eval:1',
    task: 'alert_eval',
    carId: 1,
    status: 'success',
    message: 'created 0 / triggered 2',
    durationMs: 48,
    lastSuccessAt: nowIso(),
    updatedAt: nowIso(),
  },
];

function serveStatic(pathname, res) {
  const safe = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = resolve(join(MOCK_DIST, safe));
  if (!filePath.startsWith(MOCK_DIST)) {
    res.writeHead(403);
    res.end('forbidden');
    return;
  }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    if (pathname.startsWith('/assets/') || pathname.startsWith('/icons/')) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    filePath = resolve(join(MOCK_DIST, 'index.html'));
  }
  if (!existsSync(filePath)) {
    res.writeHead(404);
    res.end('web dist missing; run pnpm build first');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(filePath)] ?? 'application/octet-stream' });
  res.end(readFileSync(filePath));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  if (req.method === 'GET' && !path.startsWith('/api/')) {
    serveStatic(path, res);
    return;
  }
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    const parsedBody = body ? JSON.parse(body) : {};
    if (path === '/api/v1/health') return ok(res, { status: 'ok' });
    if (path === '/api/v1/auth/status')
      return ok(res, { enabled: false, authenticated: true, username: null });
    if (path === '/api/v1/cars') return ok(res, { items: [car] });
    if (path === '/api/v1/cars/1/status') return ok(res, status);
    if (path === '/api/v1/stats/overview') return ok(res, overview);
    if (path === '/api/v1/drives/tags') return ok(res, { items: [{ tag: '通勤', count: 1 }] });
    if (path === '/api/v1/drives/compare') {
      const ids = (url.searchParams.get('ids') ?? '1,2').split(',').map(Number);
      const items = ids.map((id) => {
        const d = drives.find((item) => item.id === id) ?? drives[0];
        return {
          id: d.id,
          startDate: d.startDate,
          endDate: d.endDate,
          startAddress: d.startAddress,
          endAddress: d.endAddress,
          distanceKm: d.distanceKm,
          durationMin: d.durationMin,
          avgSpeedKmh: 22.5,
          speedMaxKmh: d.speedMaxKmh,
          energyKwh: d.energyKwh,
          consumptionWhKm: d.consumptionWhKm,
          ascentM: d.ascentM,
          descentM: d.descentM,
        };
      });
      return ok(res, { items });
    }
    if (path === '/api/v1/drives') {
      const from = url.searchParams.get('from') ?? '';
      const filtered =
        from >= '2026-12-29T16:00:00.000Z' ? drives.filter((d) => d.startDate >= from) : drives;
      return ok(res, {
        items: filtered,
        page: { page: 1, pageSize: 100, total: filtered.length, totalPages: 1 },
        summary: { count: 65, totalKm: 587.6, totalMinutes: 1700 },
        timezone: 'Asia/Shanghai',
      });
    }
    const driveSimilarMatch = path.match(/^\/api\/v1\/drives\/(\d+)\/similar$/);
    if (driveSimilarMatch) {
      return ok(res, {
        sourceDriveId: Number(driveSimilarMatch[1]),
        items: [{ ...driveItem({ id: 2 }), sameRoute: true }],
        total: 1,
      });
    }
    const driveMatch = path.match(/^\/api\/v1\/drives\/(\d+)$/);
    if (driveMatch && req.method === 'GET') return ok(res, buildDriveDetail(Number(driveMatch[1])));
    if (path === '/api/v1/charges/analysis') return ok(res, chargeAnalysis);
    if (path === '/api/v1/charges') {
      return ok(res, {
        items: chargeBase.map(chargeListItem),
        page: { page: 1, pageSize: 100, total: chargeBase.length, totalPages: 1 },
        summary: { count: 5, totalEnergyAddedKwh: 128.9, dcCount: 1, ongoingCount: 1 },
        timezone: 'Asia/Shanghai',
      });
    }
    const chargeCostMatch = path.match(/^\/api\/v1\/charges\/(\d+)\/cost$/);
    if (chargeCostMatch) {
      const id = Number(chargeCostMatch[1]);
      if (req.method === 'PUT') {
        const totalCost = Number(parsedBody.totalCost);
        if (!Number.isFinite(totalCost) || totalCost < 0)
          return fail(res, 400, 'VALIDATION_ERROR', '费用金额非法');
        overrides.set(id, {
          totalCost,
          unitPrice:
            parsedBody.unitPrice === null || parsedBody.unitPrice === undefined
              ? null
              : Number(parsedBody.unitPrice),
          note: parsedBody.note ?? null,
        });
        return ok(res, {
          chargingProcessId: id,
          totalCost,
          unitPrice: overrides.get(id).unitPrice,
          note: overrides.get(id).note,
          updatedAt: nowIso(),
        });
      }
      if (req.method === 'DELETE') {
        return ok(res, { chargingProcessId: id, removed: overrides.delete(id) });
      }
    }
    const chargeMatch = path.match(/^\/api\/v1\/charges\/(\d+)$/);
    if (chargeMatch) return ok(res, chargeDetail(Number(chargeMatch[1])));
    if (path === '/api/v1/charging-cost/status') {
      return ok(res, {
        geofenceCount: 1,
        touRateCount: 3,
        defaultRate: null,
        configured: true,
        app: { geofenceCount: 1, touRateCount: 3, defaultRate: null, configured: true },
        teslamate: { geofenceCount: 0, touRateCount: 0, defaultRate: null },
      });
    }
    if (path === '/api/v1/charging-cost/geofences' && req.method === 'GET')
      return ok(res, { items: geofences });
    if (path === '/api/v1/charging-cost/tou-rates' && req.method === 'GET')
      return ok(res, { items: touRates });
    if (path === '/api/v1/charging-cost/settings' && req.method === 'GET')
      return ok(res, { defaultRate: null, updatedAt: null });
    if (path === '/api/v1/battery/overview') return ok(res, batteryOverview);
    if (path === '/api/v1/stats/report') {
      return ok(res, buildStatsReport(url.searchParams.get('period') ?? 'week'));
    }
    if (path === '/api/v1/stats/trend') {
      return ok(res, buildStatsTrend(url.searchParams.get('granularity') ?? 'day'));
    }
    if (path === '/api/v1/location/heatmap') {
      return ok(res, {
        cells: [
          { latitude: 34.2301, longitude: 108.8272, samples: 120, avgSpeedKmh: 26 },
          { latitude: 34.2536, longitude: 120.1652, samples: 64, avgSpeedKmh: 18 },
          { latitude: 34.2505, longitude: 120.1605, samples: 40, avgSpeedKmh: 32 },
        ],
        cellCount: 3,
        totalSamples: 224,
        gridDeg: 0.002,
        from: null,
        to: null,
        timezone: 'Asia/Shanghai',
      });
    }
    if (path === '/api/v1/location/frequent-places') {
      return ok(res, {
        items: [
          {
            addressId: 1,
            label: '示范路',
            visits: 20,
            totalKm: 120.4,
            latitude: 34.2303,
            longitude: 108.8273,
            city: '高新区',
            county: '高新区',
          },
        ],
        totalVisits: 20,
      });
    }
    if (path === '/api/v1/location/regions') {
      return ok(res, {
        items: [{ region: '高新区', city: '示例市', trips: 30, km: 302.1 }],
        totalTrips: 30,
      });
    }
    if (path === '/api/v1/location/charging-places') {
      return ok(res, {
        items: [
          {
            label: '示例东街',
            sessions: 4,
            energyKwh: 76.16,
            latitude: 34.253648,
            longitude: 120.165182,
          },
        ],
      });
    }
    if (path === '/api/v1/location/stay-points' && req.method === 'GET') {
      return ok(res, {
        items: stayClusters,
        clusterCount: stayClusters.length,
        totalVisits: 37,
        totalDwellMin: 15564,
        clusterRadiusM: 180,
        minVisits: 2,
        timezone: 'Asia/Shanghai',
      });
    }
    if (path === '/api/v1/location/stay-points/name' && req.method === 'PUT') {
      const target = stayClusters.find((item) => item.label === parsedBody.name) ?? stayClusters[0];
      if (target) {
        target.name = parsedBody.name;
        target.isNamed = true;
        target.geofenceId = 1;
        target.geofenceName = parsedBody.name;
      }
      return ok(res, { ...geofences[0], name: parsedBody.name || '家充' });
    }
    if (path === '/api/v1/settings/data-quality') return ok(res, dataQuality);
    if (path === '/api/v1/settings/map-config') {
      return ok(res, {
        provider: 'none',
        amapKey: null,
        securityCode: null,
        note: 'AMAP_KEY_NOT_CONFIGURED',
      });
    }
    if (path === '/api/v1/channels/status') {
      return ok(res, {
        teslamateApi: {
          configured: true,
          host: 'teslamate.local:4000',
          tokenConfigured: true,
          featureRemoteCommand: false,
        },
        webhooks: [
          { kind: 'feishu', configured: true, host: 'open.feishu.cn' },
          { kind: 'wecom', configured: true, host: 'qyapi.weixin.qq.com' },
        ],
        alertJob: { intervalMinutes: 15, notificationChannels: ['feishu', 'wecom'] },
      });
    }
    if (path === '/api/v1/channels/test' && req.method === 'POST') {
      const kind = parsedBody.kind ?? 'feishu';
      return ok(res, {
        kind,
        ok: true,
        latencyMs: 3,
        message:
          kind === 'teslamate_api'
            ? 'TeslaMate API 连接正常（已读取车辆实时状态）'
            : '测试消息已发送',
      });
    }
    if (path === '/api/v1/sync/status') {
      return ok(res, {
        carId: 1,
        timezone: 'Asia/Shanghai',
        materialized: { dailyRows: 14, hourlyRows: 96, refreshedAt: nowIso() },
        cache: { redisConfigured: true, redisReady: true, driver: 'redis' },
        items: syncItems,
      });
    }
    if (path === '/api/v1/sync/refresh' && req.method === 'POST') {
      return ok(res, {
        carId: 1,
        dailyRows: 14,
        hourlyRows: 96,
        durationMs: 180,
        refreshedAt: nowIso(),
      });
    }
    if (path === '/api/v1/alerts') {
      return ok(res, {
        items: [
          {
            id: 1,
            ruleCode: 'CHARGING_INCOMPLETE',
            carId: 1,
            severity: 'warn',
            message: '充电记录未闭环已超过 6 小时',
            payload: null,
            triggeredAt: nowIso(),
            acknowledgedAt: null,
          },
        ],
        unacknowledgedCount: 1,
      });
    }
    if (path === '/api/v1/alerts/rules') {
      return ok(res, {
        items: [
          {
            code: 'LOW_BATTERY',
            name: '低电量提醒',
            description: '最近采样电量低于阈值且当前未在充电',
            enabled: true,
            threshold: { socPct: 20 },
            defaultThreshold: { socPct: 20 },
            channels: ['in_app'],
            updatedAt: null,
          },
        ],
      });
    }
    if (path === '/api/v1/settings/connections') {
      return ok(res, {
        generatedAt: nowIso(),
        appDb: {
          configured: true,
          connected: true,
          host: 'db.example.com:5432',
          latencyMs: 6,
          version: '16.4',
          error: null,
        },
        teslamateDb: {
          configured: true,
          connected: true,
          host: 'db.example.com:5432',
          latencyMs: 5,
          version: '16.4',
          error: null,
        },
        redis: {
          configured: true,
          connected: true,
          host: 'redis.example.com:6379',
          latencyMs: 2,
          driver: 'redis',
          error: null,
        },
      });
    }
    if (path === '/api/v1/maintenance') return ok(res, { items: [] });
    if (path === '/api/v1/command/catalog') return ok(res, { enabled: false, commands: [] });
    if (path === '/api/v1/command/logs') return ok(res, { items: [] });
    return fail(res, 404, 'NOT_FOUND', `no mock for ${req.method} ${path}`);
  });
});

export function startMockServer(port = 0) {
  return new Promise((resolveStart) => {
    server.listen(port, '127.0.0.1', () => {
      const address = server.address();
      resolveStart({ server, port: typeof address === 'object' && address ? address.port : port });
    });
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  startMockServer(Number(process.env.MOCK_PORT ?? 3100)).then(({ port }) => {
    console.log(`mock api + web dist on http://127.0.0.1:${port}`);
  });
}
