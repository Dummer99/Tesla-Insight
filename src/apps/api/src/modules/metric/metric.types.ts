/** 位置功率采样点（时间用 epoch 秒表示，避免时区解析） */
export interface PowerSample {
  timeSec: number;
  /** TeslaMate positions.power：kW，放电（耗电）为正、回充（回收/充电）为负（见 ADR-0001） */
  powerKw: number | null;
  isClimateOn?: boolean | null;
  /** 车速（km/h），用于能量流拆解区分行驶/驻车（ADR-0016） */
  speedKmh?: number | null;
  /** 电池加热是否开启，用于能量流拆解（ADR-0016） */
  batteryHeaterOn?: boolean | null;
}

/** 对功率采样做梯形积分后的能量结果（单位 kWh） */
export interface PowerIntegration {
  /** Σ power×Δt（带符号；放电为正、回收为负） */
  netKwhSigned: number;
  /** 放电能量 Σ power>0 积分 */
  dischargeKwh: number;
  /** 回收能量 Σ |power<0| 积分 */
  regenKwh: number;
  /** 空调开启区间的放电能量 */
  climateKwh: number;
  /** 能量流拆解（ADR-0016）：行驶中放电能量 */
  drivingKwh: number;
  /** 能量流拆解：驻车（未移动）且空调开启的放电能量 */
  parkingClimateKwh: number;
  /** 能量流拆解：电池加热开启区间的放电能量 */
  heaterKwh: number;
  /** 能量流拆解：其他驻车放电（哨兵/低压系统等） */
  otherParkingKwh: number;
  /** 参与积分的有效区间数（区间 ≤ MAX_SAMPLE_GAP_S） */
  intervalCount: number;
}

export interface EnergyConsumptionInput {
  totalKwh: number;
  totalKm: number;
}

export interface TripKwhInput {
  startUsablePct: number | null;
  endUsablePct: number | null;
  usableKwh: number | null;
}

export interface ChargingLossInput {
  addedKwh: number | null;
  usedKwh: number | null;
}

export interface ChargingAvgPowerInput {
  addedKwh: number | null;
  durationMin: number | null;
}
