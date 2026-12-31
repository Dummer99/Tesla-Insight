import {
  CARBON_KG_PER_KM,
  FUEL_CONSUMPTION_L_PER_100KM,
  FUEL_PRICE_YUAN_PER_L,
  MIN_TRIP_KM,
} from '@tesla-insight/shared';
import { roundTo } from '../../common/utils/index.js';

/** 每公里成本 cost.per_km：Σ费用 / Σ里程（元/km，2 位）；费用未配置（null）或里程过小时返回 null */
export interface CostPerKmInput {
  totalCostYuan: number | null;
  totalKm: number;
}

export function computeCostPerKm(input: CostPerKmInput): number | null {
  if (input.totalCostYuan === null || input.totalCostYuan < 0) return null;
  if (!(input.totalKm >= MIN_TRIP_KM)) return null;
  return roundTo(input.totalCostYuan / input.totalKm, 2);
}

/** 碳减排 carbon.saved：里程 × 0.192 kg CO₂/km（kg，1 位）；系数来自 shared 常量，可配置 */
export interface CarbonSavedInput {
  totalKm: number;
  factorKgPerKm?: number;
}

export function computeCarbonSaved(input: CarbonSavedInput): number {
  const factor = input.factorKgPerKm ?? CARBON_KG_PER_KM;
  return roundTo(Math.max(0, input.totalKm) * factor, 1);
}

/** 油费等效 cost.fuel_equivalent：同里程燃油车油费与节省（元，2 位） */
export interface FuelEquivalentInput {
  totalKm: number;
  /** 实际电费（同 cost.per_km 口径）；未配置传 null */
  electricityCostYuan: number | null;
  fuelConsumptionLPer100Km?: number;
  fuelPriceYuanPerL?: number;
}

export interface FuelEquivalentResult {
  fuelCostYuan: number | null;
  electricityCostYuan: number | null;
  savingYuan: number | null;
  fuelConsumptionLPer100Km: number;
  fuelPriceYuanPerL: number;
}

export function computeFuelEquivalent(input: FuelEquivalentInput): FuelEquivalentResult {
  const consumption = input.fuelConsumptionLPer100Km ?? FUEL_CONSUMPTION_L_PER_100KM;
  const price = input.fuelPriceYuanPerL ?? FUEL_PRICE_YUAN_PER_L;
  const km = Math.max(0, input.totalKm);
  const fuelCostRaw = km >= MIN_TRIP_KM ? (km / 100) * consumption * price : null;
  const fuelCostYuan = fuelCostRaw === null ? null : roundTo(fuelCostRaw, 2);
  const electricityCostYuan =
    input.electricityCostYuan === null ? null : roundTo(input.electricityCostYuan, 2);
  const savingYuan =
    fuelCostRaw !== null && input.electricityCostYuan !== null
      ? roundTo(fuelCostRaw - input.electricityCostYuan, 2)
      : null;
  return {
    fuelCostYuan,
    electricityCostYuan,
    savingYuan,
    fuelConsumptionLPer100Km: consumption,
    fuelPriceYuanPerL: price,
  };
}
