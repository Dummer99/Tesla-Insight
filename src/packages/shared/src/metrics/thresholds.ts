/**
 * 指标阈值常量（架构规范附录 A 末尾约定）。
 * 修改任何阈值均属于口径变更：需同步更新附录 A、registry 与 ADR。
 */
export const HARD_ACCEL_G = 0.3;
export const HARD_BRAKE_G = 0.35;
export const OVERSPEED_KMH = 120;
export const SOH_MIN_SOC = 95;
export const SOH_MIN_SAMPLES = 5;
export const CARBON_KG_PER_KM = 0.192;
export const MIN_TRIP_KM = 0.1;

/** 驾驶评分权重（附录 A `driving.score`）：100 − 各项加权，下限 0 */
export const DRIVING_SCORE_WEIGHTS = {
  hardAccel: 2,
  hardBrake: 3,
  overspeedRatio: 50,
  idleRatio: 20,
} as const;

/** 相邻采样点最大有效间隔（秒），超过则视为断点剔除 */
export const MAX_SAMPLE_GAP_S = 60;
export const MAX_ACCEL_SAMPLE_GAP_S = 10;

/**
 * 驾驶事件抗噪校准（ADR-0016）：
 * - 速度先做 3 点中值平滑（相邻点间隔 > 10s 不参与平滑），抑制 GPS 单点速度跳变；
 * - 加速度连续 2 个采样点同向超阈值才确认为一次急加速/急刹事件。
 */
export const DRIVING_SPEED_SMOOTH_WINDOW = 3;
export const DRIVING_EVENT_CONFIRM_SAMPLES = 2;

/** 充电可用容量估算的最小红差样本（%） */
export const CAPACITY_MIN_SOC_DELTA = 30;

/** 充电习惯评分权重（附录 A `charging.habit_score`）：100 − 低电量占比×40 − 直流占比×20，下限 0 */
export const CHARGING_HABIT_SCORE_WEIGHTS = {
  lowSocRatio: 40,
  dcRatio: 20,
} as const;

/** 充电习惯评分：低电量判定阈值（起始 SOC < 20%） */
export const HABIT_LOW_SOC_PCT = 20;

/** 油费等效参数（附录 A `cost.fuel_equivalent`）：燃油车百公里油耗（L/100km）与油价（元/L） */
export const FUEL_CONSUMPTION_L_PER_100KM = 7.5;
export const FUEL_PRICE_YUAN_PER_L = 7.8;

/** 进行中充电记录超过该小时数仍无 end_date，视为未闭环异常（UI 不再显示为「实时」；ADR-0016） */
export const ONGOING_CHARGE_STALE_HOURS = 12;
