import type { ChargeListItem, ChargeType } from '@tesla-insight/shared';
import { pickAddressLabel } from '../../common/utils/address.js';
import { toIsoOrNull, toNumberOrNull } from '../../common/utils/index.js';
import { resolveCostInfo, type AppOverrideMapEntry } from '../charging-cost/index.js';
import { computeChargingAvgPower, computeChargingLossRate } from '../metric/index.js';
import type { ChargeListRow } from './charge.types.js';

export function deriveChargeType(isDc: boolean | null, sampleCount: number): ChargeType {
  if (sampleCount === 0) return 'unknown';
  return isDc === true ? 'dc' : 'ac';
}

/** 列表行 → DTO；费用按 charging-cost 口径解析（覆盖 / 应用 TOU 优先，未配置返回 RATE_NOT_CONFIGURED） */
export function mapChargeListRow(
  row: ChargeListRow,
  override: AppOverrideMapEntry | null,
  appTouCost: number | null = null,
): ChargeListItem {
  const added = toNumberOrNull(row.charge_energy_added);
  const used = toNumberOrNull(row.charge_energy_used);
  const cost = resolveCostInfo({
    appOverrideCost: override?.totalCost ?? null,
    teslamateOverrideCost: toNumberOrNull(row.teslamate_override_cost),
    appTouCost,
    touCost: toNumberOrNull(row.cost_tou),
    baseCost: toNumberOrNull(row.cost),
  });

  return {
    id: row.id,
    carId: row.car_id,
    startDate: toIsoOrNull(row.start_date_utc) ?? new Date(0).toISOString(),
    endDate: toIsoOrNull(row.end_date_utc),
    isOngoing: row.end_date_utc === null,
    chargeType: deriveChargeType(row.is_dc, row.sample_count),
    energyAddedKwh: added,
    energyUsedKwh: used,
    durationMin: row.duration_min,
    startBatteryLevel: row.start_battery_level,
    endBatteryLevel: row.end_battery_level,
    peakPowerKw: row.peak_power_kw === null ? null : Math.round(row.peak_power_kw),
    avgPowerKw: computeChargingAvgPower({ addedKwh: added, durationMin: row.duration_min }),
    lossRatePct: computeChargingLossRate({ addedKwh: added, usedKwh: used }),
    addressLabel: pickAddressLabel({
      name: row.address_name,
      road: row.address_road,
      county: row.address_county,
      city: row.address_city,
      display: row.address_display,
    }),
    cost,
  };
}
