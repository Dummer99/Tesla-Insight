import type { ChargeListItem, DriveListItem } from '@tesla-insight/shared';

/** CSV 单元格转义：含逗号/引号/换行时加引号并双写引号 */
export function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(
  header: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>,
): string {
  const lines = [header.map(csvEscape).join(',')];
  for (const row of rows) lines.push(row.map(csvEscape).join(','));
  return lines.join('\r\n');
}

const DRIVE_HEADER = [
  'ID',
  '开始时间(UTC)',
  '结束时间(UTC)',
  '距离(km)',
  '时长(min)',
  '最高速度(km/h)',
  '能耗(Wh/km)',
  '耗电(kWh)',
  '起点',
  '终点',
  '爬升(m)',
  '下降(m)',
] as const;

export function buildDrivesCsv(items: readonly DriveListItem[]): string {
  return toCsv(
    DRIVE_HEADER,
    items.map((item) => [
      item.id,
      item.startDate,
      item.endDate,
      item.distanceKm,
      item.durationMin,
      item.speedMaxKmh,
      item.consumptionWhKm,
      item.energyKwh,
      item.startAddress,
      item.endAddress,
      item.ascentM,
      item.descentM,
    ]),
  );
}

const CHARGE_HEADER = [
  'ID',
  '开始时间(UTC)',
  '结束时间(UTC)',
  '类型',
  '进行中',
  '充入电量(kWh)',
  '消耗电量(kWh)',
  '时长(min)',
  '起始电量(%)',
  '结束电量(%)',
  '峰值功率(kW)',
  '平均功率(kW)',
  '损耗率(%)',
  '地点',
  '费用(元)',
  '费用来源',
] as const;

export function buildChargesCsv(items: readonly ChargeListItem[]): string {
  return toCsv(
    CHARGE_HEADER,
    items.map((item) => [
      item.id,
      item.startDate,
      item.endDate,
      item.chargeType,
      item.isOngoing ? '是' : '否',
      item.energyAddedKwh,
      item.energyUsedKwh,
      item.durationMin,
      item.startBatteryLevel,
      item.endBatteryLevel,
      item.peakPowerKw,
      item.avgPowerKw,
      item.lossRatePct,
      item.addressLabel,
      item.cost.amountYuan,
      item.cost.source,
    ]),
  );
}
