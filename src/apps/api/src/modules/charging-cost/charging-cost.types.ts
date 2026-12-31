import type { TouBreakdownSegment } from '@tesla-insight/shared';

export interface CostTargetRow {
  id: number;
  car_id: number;
  charge_energy_added: string | number | null;
  base_cost: string | number | null;
  cost_tou: string | number | null;
  teslamate_override_cost: string | number | null;
  teslamate_override_rate: string | number | null;
  end_date_utc: Date | string | null;
}

export interface CostStatusRow {
  geofence_count: number;
  tou_rate_count: number;
  default_rate: string | number | null;
}

export interface CostSourcesInput {
  appOverrideCost: number | null;
  teslamateOverrideCost: number | null;
  /** 应用自有电价配置计算出的 TOU 金额（ADR-0008） */
  appTouCost?: number | null;
  touCost: number | null;
  baseCost: number | null;
}

export interface CostOverrideBody {
  carId: number;
  totalCost: number;
  unitPrice?: number | null | undefined;
  note?: string | null | undefined;
}

export type CostSource = 'override' | 'teslamate_override' | 'app_tou' | 'tou' | 'teslamate' | null;

export interface CostDetail {
  amountYuan: number | null;
  source: CostSource;
  reason: 'RATE_NOT_CONFIGURED' | null;
  note: string | null;
  unitPrice: number | null;
  /** 最终来源为 app_tou 时的分时明细（峰/平/谷） */
  breakdown: TouBreakdownSegment[] | null;
  sessionFeeYuan: number | null;
}

/** selectTouBuckets 行：SQL 聚合后的上海本地（星期, 小时）电量桶 */
export interface TouBucketRow {
  charging_process_id: number;
  weekday_bit: number;
  hour: number;
  energy_kwh: string | number | null;
  /** charging_processes.charge_energy_added（权威总电量；进行中可能为空），用于归一化桶电量 */
  process_energy_added: string | number | null;
  is_dc: boolean | null;
}

/** selectChargePositions 行 */
export interface ChargePositionRow {
  charging_process_id: number;
  latitude: string | number | null;
  longitude: string | number | null;
}

export interface GeofenceBody {
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  costPerUnit?: number | null | undefined;
  sessionFee?: number | null | undefined;
}

export interface TouRateBody {
  geofenceId?: number | null | undefined;
  hourStart: number;
  hourEnd: number;
  rate: number;
  weekdayMask?: number | undefined;
  applyToDc?: boolean | undefined;
  label?: string | null | undefined;
}

export interface ChargingSettingsBody {
  defaultRate: number | null;
}
