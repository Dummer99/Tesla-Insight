import { MAX_SAMPLE_GAP_S, MIN_TRIP_KM } from '@tesla-insight/shared';
import { roundTo } from '../../common/utils/index.js';
import type {
  EnergyConsumptionInput,
  PowerIntegration,
  PowerSample,
  TripKwhInput,
} from './metric.types.js';

/**
 * 能量指标纯函数（指标口径唯一实现，单位口径见 docs/ARCHITECTURE_GOVERNANCE.md 附录 A）。
 * 功率符号约定（实测库数据，ADR-0001）：positions.power 放电（耗电）为正、能量回收/充电为负。
 * 相邻采样间隔 > MAX_SAMPLE_GAP_S(60s) 视为断点剔除。
 */
export function integratePower(samples: readonly PowerSample[]): PowerIntegration {
  let netKwhSigned = 0;
  let dischargeKwh = 0;
  let regenKwh = 0;
  let climateKwh = 0;
  let drivingKwh = 0;
  let parkingClimateKwh = 0;
  let heaterKwh = 0;
  let otherParkingKwh = 0;
  let intervalCount = 0;

  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1];
    const current = samples[index];
    if (!previous || !current) continue;

    const dt = current.timeSec - previous.timeSec;
    if (!(dt > 0) || dt > MAX_SAMPLE_GAP_S) continue;

    const prevPower = previous.powerKw;
    const curPower = current.powerKw;
    if (prevPower === null && curPower === null) continue;

    // 单侧缺失时用另一侧替代，避免误判为 0
    const startPower = prevPower ?? curPower ?? 0;
    const endPower = curPower ?? prevPower ?? 0;
    const avgKw = (startPower + endPower) / 2;
    const kwh = (avgKw * dt) / 3600;

    netKwhSigned += kwh;
    intervalCount += 1;

    if (avgKw > 0) {
      // 放电（耗电）
      dischargeKwh += kwh;
      const climateOn = current.isClimateOn === true || previous.isClimateOn === true;
      if (climateOn) climateKwh += kwh;
      const heaterOn = current.batteryHeaterOn === true || previous.batteryHeaterOn === true;
      const moving = (current.speedKmh ?? 0) > 0 || (previous.speedKmh ?? 0) > 0;
      if (heaterOn) heaterKwh += kwh;
      else if (!moving && climateOn) parkingClimateKwh += kwh;
      else if (moving) drivingKwh += kwh;
      else otherParkingKwh += kwh;
    } else if (avgKw < 0) {
      // 能量回收
      regenKwh += -kwh;
    }
  }

  return {
    netKwhSigned,
    dischargeKwh,
    regenKwh,
    climateKwh,
    drivingKwh,
    parkingClimateKwh,
    heaterKwh,
    otherParkingKwh,
    intervalCount,
  };
}

/** 百公里能耗 energy.consumption：ΣΔkWh / Σkm（Wh/km，1 位）；距离 < 0.1 km 不计入 */
export function computeEnergyConsumption(input: EnergyConsumptionInput): number | null {
  if (input.totalKm < MIN_TRIP_KM || input.totalKwh <= 0) return null;
  return roundTo((input.totalKwh * 1000) / input.totalKm, 1);
}

/** 行程耗电 energy.trip_kwh：(startUsable% − endUsable%) × usableKwh / 100（kWh，2 位） */
export function computeEnergyTripKwh(input: TripKwhInput): number | null {
  const { startUsablePct, endUsablePct, usableKwh } = input;
  if (startUsablePct === null || endUsablePct === null) return null;
  if (usableKwh === null || usableKwh <= 0) return null;
  const value = ((startUsablePct - endUsablePct) * usableKwh) / 100;
  if (value <= 0) return null;
  return roundTo(value, 2);
}

/** 表显能耗 energy.display：Σ(power × Δt) / distance（Wh/km，1 位；净耗电，回收已抵扣） */
export function computeEnergyDisplay(
  integration: PowerIntegration,
  distanceKm: number | null,
): number | null {
  if (integration.intervalCount === 0) return null;
  if (distanceKm === null || distanceKm < MIN_TRIP_KM) return null;
  return roundTo((integration.netKwhSigned * 1000) / distanceKm, 1);
}

/** 能量回收占比 energy.regen_ratio：回收电量 / 放电电量（%，1 位）；power 全空返回 null */
export function computeEnergyRegenRatio(integration: PowerIntegration): number | null {
  if (integration.intervalCount === 0 || integration.dischargeKwh <= 0) return null;
  return roundTo((integration.regenKwh / integration.dischargeKwh) * 100, 1);
}

/** 空调耗电占比 energy.climate_share：空调开启区间耗电 / 总耗电（%，1 位） */
export function computeEnergyClimateShare(integration: PowerIntegration): number | null {
  if (integration.intervalCount === 0 || integration.dischargeKwh <= 0) return null;
  return roundTo((integration.climateKwh / integration.dischargeKwh) * 100, 1);
}
