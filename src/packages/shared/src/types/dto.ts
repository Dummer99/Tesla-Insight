/**
 * 前后端共享 API DTO 契约（纯类型）。
 * 时间字段一律为 ISO 8601 UTC（带 Z）；数值为基础单位（km / kWh / kW / °C / Wh/km / 元）。
 */

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CarSummary {
  id: number;
  name: string | null;
  model: string | null;
  marketingName: string | null;
  trimBadging: string | null;
  vinMasked: string;
  displayPriority: number;
  odometerKm: number | null;
  usableKwhNew: number | null;
  dataStartDate: string | null;
  dataEndDate: string | null;
  positionCount: number;
  driveCount: number;
  chargeCount: number;
}

export interface CarListResponse {
  items: CarSummary[];
}

export interface LatestPosition {
  date: string;
  latitude: number;
  longitude: number;
  speedKmh: number | null;
  powerKw: number | null;
  batteryLevel: number | null;
  usableBatteryLevel: number | null;
  ratedRangeKm: number | null;
  idealRangeKm: number | null;
  estRangeKm: number | null;
  odometerKm: number | null;
  outsideTempC: number | null;
  insideTempC: number | null;
  elevationM: number | null;
  isClimateOn: boolean | null;
}

export interface CarStatusResponse {
  carId: number;
  fetchedAt: string;
  /** TeslaMate API 是否可达 */
  upstreamAvailable: boolean;
  /** true 表示上游不可用，latestPosition 为最后已知状态 */
  stale: boolean;
  upstream: Record<string, unknown> | null;
  latestPosition: LatestPosition | null;
  latestUpdateVersion: string | null;
  car: CarSummary | null;
}

export interface DriveListItem {
  id: number;
  carId: number;
  startDate: string;
  endDate: string | null;
  distanceKm: number | null;
  durationMin: number | null;
  speedMaxKmh: number | null;
  powerMaxKw: number | null;
  powerMinKw: number | null;
  startKm: number | null;
  endKm: number | null;
  startAddress: string | null;
  endAddress: string | null;
  ascentM: number | null;
  descentM: number | null;
  energyKwh: number | null;
  consumptionWhKm: number | null;
  /** 应用自有行程标注（app.drive_annotations，ADR-0009） */
  tags: string[];
  note: string | null;
}

export interface DriveListSummary {
  count: number;
  totalKm: number;
  totalMinutes: number;
}

export interface DriveListResponse {
  items: DriveListItem[];
  page: PageMeta;
  summary: DriveListSummary;
  timezone: 'Asia/Shanghai';
}

export interface DriveSeriesPoint {
  tSec: number;
  speedKmh: number | null;
  powerKw: number | null;
  batteryLevel: number | null;
  elevationM: number | null;
}

export interface DriveTrackPoint {
  /** 相对行程开始的秒数（用于轨迹回放进度） */
  tSec: number;
  latitude: number;
  longitude: number;
  speedKmh: number | null;
  powerKw: number | null;
  elevationM: number | null;
}

export interface DriveEnergyBreakdown {
  /** 放电能量合计（kW，kWh，2 位） */
  dischargeKwh: number;
  /** 行驶中放电 */
  drivingKwh: number;
  /** 驻车空调放电 */
  parkingClimateKwh: number;
  /** 电池加热放电 */
  heaterKwh: number;
  /** 其他驻车放电 */
  otherParkingKwh: number;
  /** 能量回收 */
  regenKwh: number;
}

export interface DriveMetrics {
  metricId: 'energy.display';
  consumptionWhKm: number | null;
  tripKwh: {
    metricId: 'energy.trip_kwh';
    value: number | null;
    /** true 表示由功率积分估算（usable_battery_level 缺失或样本被抽稀） */
    estimated: boolean;
  };
  displayWhKm: number | null;
  regenRatioPct: number | null;
  climateSharePct: number | null;
}

export interface DriveDetail extends DriveListItem {
  startBatteryLevel: number | null;
  endBatteryLevel: number | null;
  usableBatteryStartPct: number | null;
  usableBatteryEndPct: number | null;
  outsideTempAvgC: number | null;
  insideTempAvgC: number | null;
  climateUsed: boolean | null;
  startRatedRangeKm: number | null;
  endRatedRangeKm: number | null;
  series: DriveSeriesPoint[];
  track: DriveTrackPoint[];
  trackPointCount: number;
  /** 原始定位点是否超过单次返回上限而被抽稀 */
  sampled: boolean;
  metrics: DriveMetrics;
  /** 驾驶行为（M6）：服务端 SQL 基于原始采样聚合，评分为 metric 纯函数计算 */
  driving: DriveDriving;
  /** 能量流拆解（ADR-0016）：基于抽稀采样功率积分，采样抽稀时标记为估算 */
  energyBreakdown: DriveEnergyBreakdown | null;
  timezone: 'Asia/Shanghai';
}

export type ChargeType = 'dc' | 'ac' | 'unknown';

export interface ChargeCostInfo {
  /** 元；null 表示未配置任何费用来源（禁止展示为 0） */
  amountYuan: number | null;
  source: 'override' | 'teslamate_override' | 'app_tou' | 'tou' | 'teslamate' | null;
  reason: 'RATE_NOT_CONFIGURED' | null;
}

export interface ChargeListItem {
  id: number;
  carId: number;
  startDate: string;
  endDate: string | null;
  isOngoing: boolean;
  chargeType: ChargeType;
  energyAddedKwh: number | null;
  energyUsedKwh: number | null;
  durationMin: number | null;
  startBatteryLevel: number | null;
  endBatteryLevel: number | null;
  peakPowerKw: number | null;
  avgPowerKw: number | null;
  lossRatePct: number | null;
  addressLabel: string | null;
  cost: ChargeCostInfo;
}

export interface ChargeListResponse {
  items: ChargeListItem[];
  page: PageMeta;
  summary: {
    count: number;
    totalEnergyAddedKwh: number;
    dcCount: number;
    ongoingCount: number;
  };
  timezone: 'Asia/Shanghai';
}

export interface ChargeSample {
  tSec: number;
  powerKw: number;
  batteryLevel: number | null;
  voltageV: number | null;
  currentA: number | null;
  phases: number | null;
  energyAddedKwh: number | null;
  outsideTempC: number | null;
  batteryHeaterOn: boolean | null;
}

export interface TouBreakdownSegment {
  label: string;
  energyKwh: number;
  costYuan: number;
  /** 加权均价（元/kWh） */
  averageRate: number | null;
}

export interface ChargeDetail extends ChargeListItem {
  outsideTempAvgC: number | null;
  startRatedRangeKm: number | null;
  endRatedRangeKm: number | null;
  costNote: string | null;
  costUnitPrice: number | null;
  /** 应用 TOU 计算的分时费用明细（峰/平/谷）；仅当最终费用来源为 app_tou 时非空 */
  touBreakdown: TouBreakdownSegment[] | null;
  sessionFeeYuan: number | null;
  samples: ChargeSample[];
  sampleCount: number;
  timezone: 'Asia/Shanghai';
}

export interface CostOverrideRequest {
  carId: number;
  totalCost: number;
  unitPrice?: number | null;
  note?: string | null;
}

export interface CostOverrideResponse {
  chargingProcessId: number;
  totalCost: number;
  unitPrice: number | null;
  note: string | null;
  updatedAt: string;
}

export interface CostOverrideRemovalResponse {
  chargingProcessId: number;
  removed: boolean;
}

export interface ChargingCostStatus {
  /** 合并计数（app 自有配置 + TeslaMate 公开表） */
  geofenceCount: number;
  touRateCount: number;
  defaultRate: number | null;
  configured: boolean;
  /** 应用自有的电价配置（ADR-0008） */
  app: {
    geofenceCount: number;
    touRateCount: number;
    defaultRate: number | null;
    configured: boolean;
  };
  /** TeslaMate 公开表（只读） */
  teslamate: {
    geofenceCount: number;
    touRateCount: number;
    defaultRate: number | null;
  };
}

export interface StatusTimelineSegment {
  kind: 'drive' | 'charge' | 'online' | 'offline' | 'asleep';
  /** 距当日 00:00（Asia/Shanghai）的分钟数，[0, 1440] */
  startMinute: number;
  endMinute: number;
}

export interface OverviewAlert {
  code: string;
  severity: 'warn' | 'info';
  text: string;
}

export interface OverviewResponse {
  carId: number;
  timezone: 'Asia/Shanghai';
  generatedAt: string;
  today: {
    km: number;
    trips: number;
    minutes: number;
    chargedKwh: number;
    chargeCount: number;
    costYuan: number | null;
  };
  last7d: { km: number; trips: number };
  last14d: {
    km: number;
    trips: number;
    hours: number;
    energyKwh: number | null;
    avgConsumptionWhKm: number | null;
    avgSpeedKmh: number | null;
    ascentM: number;
    descentM: number;
  };
  daily: Array<{ day: string; km: number }>;
  recentDrives: DriveListItem[];
  recentCharge: ChargeListItem | null;
  statusTimeline: StatusTimelineSegment[];
  alerts: OverviewAlert[];
}

export interface DataQualityField {
  table: string;
  field: string;
  total: number;
  nonNull: number;
  missingRatePct: number;
  thresholdPct: number;
  degraded: boolean;
}

export interface DataQualityTable {
  name: string;
  rowCount: number;
}

export interface DataQualityCheck {
  code: string;
  severity: 'ok' | 'warn' | 'info';
  title: string;
  detail: string;
}

export interface DbConnectionInfo {
  configured: boolean;
  connected: boolean;
  /** 主机:端口（不含账号/密码） */
  host: string | null;
  latencyMs: number | null;
  version: string | null;
  error: string | null;
}

export interface RedisConnectionInfo {
  configured: boolean;
  connected: boolean;
  /** 主机:端口（不含密码） */
  host: string | null;
  latencyMs: number | null;
  /** redis = 已启用 Redis；memory = 降级为进程内 LRU */
  driver: 'redis' | 'memory';
  error: string | null;
}

export interface ConnectionStatusResponse {
  generatedAt: string;
  /** 应用库（DATABASE_URL，app schema 读写） */
  appDb: DbConnectionInfo;
  /** TeslaMate 只读库（TESLAMATE_DSN） */
  teslamateDb: DbConnectionInfo;
  /** 可选 Redis 缓存 */
  redis: RedisConnectionInfo;
}

export interface DataQualityResponse {
  carId: number;
  timezone: 'Asia/Shanghai';
  generatedAt: string;
  tables: DataQualityTable[];
  fields: DataQualityField[];
  dataStartDate: string | null;
  dataEndDate: string | null;
  dataSpanDays: number | null;
  checks: DataQualityCheck[];
  teslamateVersion: string | null;
  extensionVersion: string | null;
}

/* ============================ 电池健康（M5） ============================ */

export interface BatterySohPoint {
  capturedAt: string;
  soc: number;
  ratedRangeKm: number;
  sohPct: number;
}

export interface BatteryCapacitySample {
  chargingProcessId: number;
  endedAt: string;
  addedKwh: number;
  deltaSocPct: number;
  capacityKwh: number;
}

export interface BatteryOverviewResponse {
  carId: number;
  timezone: 'Asia/Shanghai';
  generatedAt: string;
  captured: { newSnapshots: number; totalSnapshots: number };
  profile: {
    nominalRatedRangeKm: number | null;
    usableKwhNew: number | null;
    note: string | null;
    updatedAt: string | null;
  };
  soh: {
    metricId: 'battery.soh';
    value: number | null;
    nominalRangeKm: number | null;
    nominalSource: 'profile' | null;
    latestRatedRangeKm: number | null;
    sampleCount: number;
    minSamples: number;
    dataReady: boolean;
    reason: 'NOMINAL_RANGE_NOT_CONFIGURED' | 'DATA_NOT_READY' | null;
    series: BatterySohPoint[];
  };
  capacity: {
    metricId: 'battery.capacity_est';
    latestKwh: number | null;
    averageKwh: number | null;
    samples: BatteryCapacitySample[];
  };
  rangeAchievement: {
    metricId: 'battery.range_achievement';
    value: number | null;
    actualKm: number;
    ratedDropKm: number;
    tripsUsed: number;
    tripsExcluded: number;
  };
  habits: {
    totalCharges: number;
    completedCharges: number;
    ongoingCharges: number;
    dcCount: number;
    acCount: number;
    avgDurationMin: number | null;
    fullChargeCount: number;
    lowSocCount: number;
    outsideTempAvgC: number | null;
  };
  /** 充电习惯评分（指标 charging.habit_score）：基于已完成充电汇总的纯函数结果 */
  habitScore: {
    metricId: 'charging.habit_score';
    value: number | null;
    lowSocRatioPct: number | null;
    dcRatioPct: number | null;
    note: 'DATA_NOT_READY' | null;
  };
}

export interface BatteryProfileUpdateRequest {
  nominalRatedRangeKm?: number | null;
  usableKwhNew?: number | null;
  note?: string | null;
}

export interface BatteryProfileResponse {
  carId: number;
  nominalRatedRangeKm: number | null;
  usableKwhNew: number | null;
  note: string | null;
  updatedAt: string;
}

export interface BatteryCaptureResponse {
  carId: number;
  captured: number;
  totalSnapshots: number;
}

/* ============================ 驾驶行为（M6） ============================ */

export interface DriveDrivingEvent {
  kind: 'accel' | 'brake';
  /** 相对行程开始的秒数 */
  tSec: number;
  latitude: number | null;
  longitude: number | null;
  speedKmh: number | null;
  accelG: number;
}

export interface DriveDriving {
  metricId: 'driving.score';
  score: number | null;
  hardAccelCount: number;
  hardBrakeCount: number;
  overspeedRatioPct: number | null;
  idleRatioPct: number | null;
  overspeedSec: number;
  idleSec: number;
  movingSec: number;
  events: DriveDrivingEvent[];
}

/* ============================ 地图与地理（M7） ============================ */

export interface HeatmapCell {
  latitude: number;
  longitude: number;
  samples: number;
  avgSpeedKmh: number | null;
}

export interface HeatmapResponse {
  cells: HeatmapCell[];
  cellCount: number;
  totalSamples: number;
  gridDeg: number;
  from: string | null;
  to: string | null;
  timezone: 'Asia/Shanghai';
}

export interface FrequentPlace {
  addressId: number;
  label: string;
  visits: number;
  totalKm: number;
  latitude: number | null;
  longitude: number | null;
  city: string | null;
  county: string | null;
}

export interface FrequentPlacesResponse {
  items: FrequentPlace[];
  totalVisits: number;
}

export interface RegionFootprint {
  region: string;
  city: string | null;
  trips: number;
  km: number;
}

export interface RegionFootprintResponse {
  items: RegionFootprint[];
  totalTrips: number;
}

export interface ChargingPlace {
  label: string;
  sessions: number;
  energyKwh: number;
  latitude: number | null;
  longitude: number | null;
}

export interface ChargingPlacesResponse {
  items: ChargingPlace[];
}

/* ============================ 统计报表（M8） ============================ */

export type ReportPeriodKind = 'week' | 'month' | 'year';

export interface ReportPeriodInfo {
  kind: ReportPeriodKind;
  /** week: 周一日期 YYYY-MM-DD；month: YYYY-MM */
  key: string;
  label: string;
  /** UTC ISO，半开区间 [from, to) */
  from: string;
  to: string;
}

export interface StatsReportDrive {
  km: number;
  trips: number;
  minutes: number;
  energyKwh: number | null;
  avgConsumptionWhKm: number | null;
  avgSpeedKmh: number | null;
  ascentM: number;
  descentM: number;
  avgOutsideTempC: number | null;
}

export interface StatsReportCharge {
  count: number;
  energyAddedKwh: number;
  dcCount: number;
}

export interface StatsReportCost {
  metricId: 'cost.per_km';
  totalCostYuan: number | null;
  pricedCharges: number;
  unpricedCharges: number;
  costPerKm: number | null;
  note: 'RATE_NOT_CONFIGURED' | 'PARTIAL' | null;
}

export interface StatsReportState {
  metricId: 'state.online_rate';
  onlineRatePct: number | null;
  onlineHours: number;
  idleHours: number;
  asleepHours: number;
  note: 'ASLEEP_APPROX_OFFLINE' | null;
}

export interface StatsReportRankedDrive {
  driveId: number;
  role: 'best' | 'worst';
  startDate: string;
  distanceKm: number;
  durationMin: number | null;
  consumptionWhKm: number;
  startAddress: string | null;
  endAddress: string | null;
}

export interface StatsReportTempBucket {
  /** 车外温度区间：lt0(<0°C) / 0_10 / 10_20 / 20_30 / ge30(≥30°C) */
  bucket: 'lt0' | '0_10' | '10_20' | '20_30' | 'ge30';
  trips: number;
  totalKm: number;
  totalEnergyKwh: number | null;
  consumptionWhKm: number | null;
}

export interface StatsReportTempConsumption {
  /** 各温度桶能耗口径同 energy.consumption（净耗电 ÷ 里程） */
  metricId: 'energy.consumption';
  buckets: StatsReportTempBucket[];
  /** 未纳入温度分桶的行程数（短途、缺车外温度或无有效采样） */
  tripsExcluded: number;
}

export interface StatsReportFuelEquivalent {
  metricId: 'cost.fuel_equivalent';
  /** 同里程燃油车油费（元） */
  fuelCostYuan: number | null;
  /** 实际电费（元，费用口径同 cost.per_km；未配置为 null） */
  electricityCostYuan: number | null;
  /** 预计节省（元）= 等效油费 − 实际电费；电费未配置为 null（不伪造） */
  savingYuan: number | null;
  fuelConsumptionLPer100Km: number;
  fuelPriceYuanPerL: number;
  note: 'RATE_NOT_CONFIGURED' | null;
}

export interface StatsReportResponse {
  carId: number;
  timezone: 'Asia/Shanghai';
  generatedAt: string;
  period: ReportPeriodInfo;
  previousPeriod: ReportPeriodInfo;
  drive: StatsReportDrive;
  previousDrive: StatsReportDrive;
  compare: {
    kmPct: number | null;
    tripsPct: number | null;
    energyPct: number | null;
    consumptionPct: number | null;
  };
  charge: StatsReportCharge;
  previousCharge: StatsReportCharge;
  cost: StatsReportCost;
  fuelEquivalent: StatsReportFuelEquivalent;
  carbon: { metricId: 'carbon.saved'; kg: number | null };
  state: StatsReportState;
  tempConsumption: StatsReportTempConsumption;
  ranked: StatsReportRankedDrive[];
}

export type TrendGranularity = 'day' | 'week' | 'month';

export interface StatsTrendPoint {
  /** day: YYYY-MM-DD；week: 周一起始日期；month: YYYY-MM */
  bucket: string;
  km: number;
  energyKwh: number | null;
  consumptionWhKm: number | null;
  avgTempC: number | null;
}

export interface StatsTrendResponse {
  carId: number;
  timezone: 'Asia/Shanghai';
  granularity: TrendGranularity;
  from: string;
  to: string;
  points: StatsTrendPoint[];
}

/* ============================ 远程命令（P2） ============================ */

export type RemoteCommandName =
  | 'lock'
  | 'unlock'
  | 'climate_on'
  | 'climate_off'
  | 'set_charge_limit'
  | 'start_charging'
  | 'stop_charging'
  | 'flash'
  | 'honk';

export interface CommandCatalogItem {
  name: RemoteCommandName;
  dangerous: boolean;
  requiresStateCheck: boolean;
  description: string;
}

export interface CommandCatalogResponse {
  enabled: boolean;
  commands: CommandCatalogItem[];
}

export interface CommandExecuteRequest {
  command: RemoteCommandName;
  params?: Record<string, unknown>;
  idempotencyKey?: string;
}

export interface CommandExecuteResponse {
  requestId: string;
  carId: number;
  command: RemoteCommandName;
  result: 'success';
  durationMs: number;
  upstream: Record<string, unknown> | null;
}

export type CommandLogResult = 'success' | 'failed' | 'rejected' | 'timeout';

export interface CommandLogItem {
  id: number;
  requestId: string;
  carId: number;
  command: string;
  params: Record<string, unknown> | null;
  result: CommandLogResult;
  errorCode: string | null;
  durationMs: number | null;
  actor: string;
  sourceIp: string | null;
  createdAt: string;
}

export interface CommandLogsResponse {
  items: CommandLogItem[];
}

/* ============================ 告警与提醒（P2） ============================ */

export type AlertRuleCode =
  | 'LOW_BATTERY'
  | 'CHARGING_INCOMPLETE'
  | 'LONG_PARKED'
  | 'SOH_DROP'
  | 'MAINTENANCE_DUE'
  | 'INSURANCE_EXPIRY'
  | 'INSPECTION_EXPIRY';

export type AlertSeverity = 'info' | 'warn';

export interface AlertRuleItem {
  code: AlertRuleCode;
  name: string;
  description: string;
  enabled: boolean;
  threshold: Record<string, number>;
  defaultThreshold: Record<string, number>;
  channels: string[];
  updatedAt: string | null;
}

export interface AlertRulesResponse {
  items: AlertRuleItem[];
}

export interface AlertRuleUpdateRequest {
  enabled?: boolean;
  threshold?: Record<string, number>;
  channels?: string[];
}

export interface AlertItem {
  id: number;
  ruleCode: string;
  carId: number;
  severity: AlertSeverity;
  message: string;
  payload: Record<string, unknown> | null;
  triggeredAt: string;
  acknowledgedAt: string | null;
}

export interface AlertsResponse {
  items: AlertItem[];
  unacknowledgedCount: number;
}

export interface AlertEvaluateResponse {
  carId: number;
  evaluatedAt: string;
  created: number;
  triggered: number;
  alerts: AlertItem[];
}

export interface AlertAcknowledgeResponse {
  id: number;
  acknowledgedAt: string;
}

/* ============================ 保养 / 保险 / 年检（P2） ============================ */

export type MaintenanceType = 'maintenance' | 'insurance' | 'inspection' | 'other';

export interface MaintenanceItem {
  id: number;
  carId: number;
  type: MaintenanceType;
  title: string;
  odometerKm: number | null;
  performedAt: string | null;
  dueAt: string | null;
  dueOdometerKm: number | null;
  costYuan: number | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceListResponse {
  items: MaintenanceItem[];
}

export interface MaintenanceUpsertRequest {
  type: MaintenanceType;
  title: string;
  odometerKm?: number | null;
  performedAt?: string | null;
  dueAt?: string | null;
  dueOdometerKm?: number | null;
  costYuan?: number | null;
  note?: string | null;
}

/* ============================ 电价与围栏配置（ADR-0008） ============================ */

export interface ChargingGeofenceItem {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  costPerUnit: number | null;
  sessionFee: number | null;
  billingType: 'per_kwh';
  ruleCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChargingGeofenceListResponse {
  items: ChargingGeofenceItem[];
}

export interface ChargingGeofenceUpsertRequest {
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  costPerUnit?: number | null;
  sessionFee?: number | null;
}

export interface TouRateItem {
  id: number;
  geofenceId: number | null;
  geofenceName: string | null;
  hourStart: number;
  hourEnd: number;
  rate: number;
  weekdayMask: number;
  applyToDc: boolean;
  label: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TouRateListResponse {
  items: TouRateItem[];
}

export interface TouRateUpsertRequest {
  geofenceId?: number | null;
  hourStart: number;
  hourEnd: number;
  rate: number;
  weekdayMask?: number;
  applyToDc?: boolean;
  label?: string | null;
}

export interface ChargingSettingsResponse {
  defaultRate: number | null;
  updatedAt: string | null;
}

export interface ChargingSettingsUpdateRequest {
  defaultRate: number | null;
}

/* ============================ 行程增强（ADR-0009） ============================ */

export interface DriveAnnotationRequest {
  carId: number;
  tags: string[];
  note?: string | null;
}

export interface DriveAnnotationResponse {
  driveId: number;
  tags: string[];
  note: string | null;
  updatedAt: string;
}

export interface DriveAnnotationRemovalResponse {
  driveId: number;
  removed: boolean;
}

export interface DriveTagSummaryItem {
  tag: string;
  count: number;
}

export interface DriveTagListResponse {
  items: DriveTagSummaryItem[];
}

export interface DriveSimilarItem extends DriveListItem {
  /** 起终点地址完全一致为 true；仅共享起点或终点为 false */
  sameRoute: boolean;
}

export interface DriveSimilarResponse {
  sourceDriveId: number;
  items: DriveSimilarItem[];
  total: number;
}

export interface DriveCompareItem {
  id: number;
  startDate: string;
  endDate: string | null;
  startAddress: string | null;
  endAddress: string | null;
  distanceKm: number | null;
  durationMin: number | null;
  avgSpeedKmh: number | null;
  speedMaxKmh: number | null;
  energyKwh: number | null;
  consumptionWhKm: number | null;
  ascentM: number | null;
  descentM: number | null;
}

export interface DriveCompareResponse {
  items: DriveCompareItem[];
}
/* ============================ 充电分析（充电站统计 / 直流交流占比 / 时段分布） ============================ */

export interface ChargeAnalysisTypeShare {
  count: number;
  energyKwh: number;
  /** 次数占比 %；周期内无充电记录时为 null */
  countSharePct: number | null;
  /** 电量占比 %；周期内总电量为 0 时为 null */
  energySharePct: number | null;
}

export interface ChargeAnalysisSummary {
  chargeCount: number;
  totalEnergyKwh: number;
  totalDurationMin: number;
  avgEnergyKwh: number | null;
  dc: ChargeAnalysisTypeShare;
  ac: ChargeAnalysisTypeShare;
  /** 无充电采样、无法判定交直流的次数 */
  unknownCount: number;
}

export interface ChargeAnalysisStation {
  addressId: number | null;
  label: string;
  city: string | null;
  county: string | null;
  chargeCount: number;
  energyKwh: number;
  lastChargeDate: string | null;
}

export interface ChargeAnalysisHourBucket {
  hour: number;
  count: number;
  energyKwh: number;
}

export interface ChargeAnalysisResponse {
  carId: number;
  from: string;
  to: string;
  timezone: 'Asia/Shanghai';
  summary: ChargeAnalysisSummary;
  stations: ChargeAnalysisStation[];
  /** 周期内去重充电地点总数 */
  stationCount: number;
  /** 固定 24 项（0–23 时，Asia/Shanghai，按充电开始时刻） */
  hourly: ChargeAnalysisHourBucket[];
  peakHour: number | null;
}

/* ============================ 地理补全：停留点聚类 / 地址命名 / 地图配置（ADR-0011） ============================ */

export interface StayPointClusterItem {
  id: string;
  /** 主地址标签（地址字典） */
  label: string;
  /** 展示名称：命中 app 围栏时为围栏名称，否则同 label */
  name: string;
  /** 聚类质心（WGS84） */
  latitude: number;
  longitude: number;
  /** 建议围栏半径（米）：已命中围栏时为该围栏半径，否则按簇跨度推算 */
  radiusM: number;
  visits: number;
  /** 累计停留时长（分钟，到下一次行程开始） */
  dwellMin: number;
  addressIds: number[];
  addressCount: number;
  city: string | null;
  county: string | null;
  /** 质心命中的 app 围栏（charging_geofences） */
  geofenceId: number | null;
  geofenceName: string | null;
  isNamed: boolean;
}

export interface StayPointsResponse {
  items: StayPointClusterItem[];
  clusterCount: number;
  totalVisits: number;
  totalDwellMin: number;
  /** 聚类半径（米） */
  clusterRadiusM: number;
  minVisits: number;
  timezone: 'Asia/Shanghai';
}

export interface StayPointNameRequest {
  carId: number;
  /** 已有 app 围栏 ID：重命名该围栏；缺省则新建围栏命名该停留点 */
  geofenceId?: number | null;
  name: string;
  latitude: number;
  longitude: number;
  radiusM?: number;
}

export interface MapConfigResponse {
  provider: 'amap' | 'none';
  /** 高德 JS API 2.0 Web 端 Key（来自环境变量 AMAP_WEB_KEY；仅配置后前端才按需加载） */
  amapKey: string | null;
  securityCode: string | null;
  note: 'AMAP_KEY_NOT_CONFIGURED' | null;
}

/* ============================ 鉴权与通道联调（ADR-0012 / ADR-0014） ============================ */

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  username: string;
  /** 会话令牌（同时写入 httpOnly Cookie；原生/非浏览器客户端可用 Authorization: Bearer） */
  token: string;
  expiresAt: string;
  ttlSeconds: number;
}

export interface AuthStatusResponse {
  /** 是否启用登录（AUTH_USERNAME + AUTH_PASSWORD_HASH 配置即启用；否则本地单用户模式） */
  enabled: boolean;
  authenticated: boolean;
  username: string | null;
}

export interface LogoutResponse {
  loggedOut: boolean;
}

export type ChannelKind = 'teslamate_api' | 'feishu' | 'wecom';

export interface ChannelStatusResponse {
  teslamateApi: {
    configured: boolean;
    /** 仅暴露主机名（不含路径/令牌） */
    host: string | null;
    tokenConfigured: boolean;
    featureRemoteCommand: boolean;
  };
  webhooks: Array<{
    kind: 'feishu' | 'wecom';
    configured: boolean;
    host: string | null;
  }>;
  alertJob: {
    intervalMinutes: number;
    /** 已配置的推送通道（feishu / wecom） */
    notificationChannels: Array<'feishu' | 'wecom'>;
  };
}

export interface ChannelTestRequest {
  kind: ChannelKind;
  /** kind = teslamate_api 时必填：测试读取该车辆的实时状态 */
  carId?: number;
}

export interface ChannelTestResponse {
  kind: ChannelKind;
  ok: boolean;
  latencyMs: number;
  message: string;
}

/* ============================ 工程收尾：物化快照 / 预计算 / 同步状态（ADR-0015） ============================ */

export interface SyncStateItem {
  key: string;
  task: string;
  carId: number | null;
  status: 'success' | 'failed' | 'running' | string;
  message: string | null;
  durationMs: number | null;
  lastSuccessAt: string | null;
  updatedAt: string;
}

export interface SyncStatusResponse {
  carId: number;
  timezone: 'Asia/Shanghai';
  materialized: {
    dailyRows: number;
    hourlyRows: number;
    refreshedAt: string | null;
  };
  cache: {
    redisConfigured: boolean;
    redisReady: boolean;
    driver: 'redis' | 'memory';
  };
  items: SyncStateItem[];
}

export interface SyncRefreshResponse {
  carId: number;
  dailyRows: number;
  hourlyRows: number;
  durationMs: number;
  refreshedAt: string;
}
