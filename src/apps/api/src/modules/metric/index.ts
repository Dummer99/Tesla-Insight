export {
  computeEnergyClimateShare,
  computeEnergyConsumption,
  computeEnergyDisplay,
  computeEnergyRegenRatio,
  computeEnergyTripKwh,
  integratePower,
} from './metric.energy.js';
export {
  HABIT_LOW_SOC_THRESHOLD_PCT,
  computeChargingAvgPower,
  computeChargingHabitScore,
  computeChargingLossRate,
  computeChargingPeakPower,
  type ChargingHabitScoreInput,
  type ChargingHabitScoreResult,
} from './metric.charging.js';
export type {
  ChargingAvgPowerInput,
  ChargingLossInput,
  EnergyConsumptionInput,
  PowerIntegration,
  PowerSample,
  TripKwhInput,
} from './metric.types.js';
export {
  computeBatterySoh,
  computeCapacityEst,
  computeRangeAchievement,
  type BatterySohInput,
  type CapacityEstInput,
  type RangeAchievementInput,
  type RangeAchievementResult,
} from './metric.battery.js';
export {
  GRAVITY_MPS2,
  computeDrivingScore,
  computeIdleRatio,
  computeOverspeedRatio,
  detectDrivingEvents,
  type DetectedDrivingEvent,
  type DrivingDetectionResult,
  type DrivingScoreInput,
  type DrivingSpeedSample,
} from './metric.driving.js';
export {
  computeCarbonSaved,
  computeCostPerKm,
  computeFuelEquivalent,
  type CarbonSavedInput,
  type CostPerKmInput,
  type FuelEquivalentInput,
  type FuelEquivalentResult,
} from './metric.cost.js';
export {
  computeIdleHours,
  computeOnlineRate,
  secondsToHours,
  type IdleHoursInput,
  type OnlineRateInput,
} from './metric.state.js';
