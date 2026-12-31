import { describe, expect, it } from 'vitest';
import {
  consumptionUnitLabel,
  distanceUnitLabel,
  toDisplayConsumption,
  toDisplayDistance,
  toDisplaySpeed,
  toDisplayTemperature,
} from './units';

describe('display unit conversions (base units from API)', () => {
  it('keeps metric values unchanged', () => {
    expect(toDisplayDistance(100, 'km')).toBe(100);
    expect(toDisplayConsumption(171, 'km')).toBe(171);
    expect(toDisplayTemperature(8.5, 'C')).toBe(8.5);
    expect(distanceUnitLabel('km')).toBe('km');
    expect(consumptionUnitLabel('km')).toBe('Wh/km');
  });

  it('converts to imperial units', () => {
    expect(toDisplayDistance(100, 'mi')).toBeCloseTo(62.137, 2);
    expect(toDisplaySpeed(100, 'mi')).toBeCloseTo(62.137, 2);
    expect(toDisplayConsumption(171, 'mi')).toBeCloseTo(275.2, 1);
    expect(toDisplayTemperature(8.5, 'F')).toBeCloseTo(47.3, 1);
    expect(consumptionUnitLabel('mi')).toBe('Wh/mi');
  });
});
