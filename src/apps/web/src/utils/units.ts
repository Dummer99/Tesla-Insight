/**
 * 展示单位换算唯一入口（规范 §5.5 / §6）：
 * API 只输出基础单位（km / km/h / kWh / kW / °C / Wh/km / 元），换算只发生在本文件。
 */
export type DistanceUnit = 'km' | 'mi';
export type TemperatureUnit = 'C' | 'F';

export const KM_PER_MILE = 1.609344;

export function toDisplayDistance(km: number, unit: DistanceUnit): number {
  return unit === 'mi' ? km / KM_PER_MILE : km;
}

export function toDisplaySpeed(kmh: number, unit: DistanceUnit): number {
  return toDisplayDistance(kmh, unit);
}

export function toDisplayConsumption(whPerKm: number, unit: DistanceUnit): number {
  return unit === 'mi' ? whPerKm * KM_PER_MILE : whPerKm;
}

export function toDisplayTemperature(celsius: number, unit: TemperatureUnit): number {
  return unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
}

export function distanceUnitLabel(unit: DistanceUnit): string {
  return unit === 'mi' ? 'mi' : 'km';
}

export function speedUnitLabel(unit: DistanceUnit): string {
  return unit === 'mi' ? 'mph' : 'km/h';
}

export function consumptionUnitLabel(unit: DistanceUnit): string {
  return unit === 'mi' ? 'Wh/mi' : 'Wh/km';
}

export function temperatureUnitLabel(unit: TemperatureUnit): string {
  return unit === 'F' ? '°F' : '°C';
}
