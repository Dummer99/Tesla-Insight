import { describe, expect, it } from 'vitest';
import { ERROR_CODES, ERROR_HTTP_STATUS } from '../errors.js';
import { METRIC_DEFINITIONS, METRIC_REGISTRY, isRegisteredMetricId } from './registry.js';
import {
  CARBON_KG_PER_KM,
  HARD_ACCEL_G,
  HARD_BRAKE_G,
  MIN_TRIP_KM,
  OVERSPEED_KMH,
  SOH_MIN_SAMPLES,
  SOH_MIN_SOC,
} from './thresholds.js';

describe('metric registry', () => {
  it('registers every metric id exactly once', () => {
    const ids = METRIC_DEFINITIONS.map((definition) => definition.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(METRIC_REGISTRY.size).toBe(METRIC_DEFINITIONS.length);
  });

  it('uses domain.metric id format', () => {
    for (const definition of METRIC_DEFINITIONS) {
      expect(definition.id).toMatch(/^[a-z]+\.[a-z_]+$/);
      expect(definition.name.length).toBeGreaterThan(0);
      expect(definition.unit.length).toBeGreaterThan(0);
      expect(definition.precision).toBeGreaterThanOrEqual(0);
    }
  });

  it('looks up definitions only for registered ids', () => {
    expect(isRegisteredMetricId('energy.consumption')).toBe(true);
    expect(isRegisteredMetricId('energy.unknown')).toBe(false);
    expect(METRIC_REGISTRY.get('energy.consumption')?.unit).toBe('Wh/km');
  });
});

describe('thresholds', () => {
  it('keeps appendix A threshold values', () => {
    expect(HARD_ACCEL_G).toBe(0.3);
    expect(HARD_BRAKE_G).toBe(0.35);
    expect(OVERSPEED_KMH).toBe(120);
    expect(SOH_MIN_SOC).toBe(95);
    expect(SOH_MIN_SAMPLES).toBe(5);
    expect(CARBON_KG_PER_KM).toBe(0.192);
    expect(MIN_TRIP_KM).toBe(0.1);
  });
});

describe('error codes', () => {
  it('maps every error code to an HTTP status', () => {
    for (const code of Object.values(ERROR_CODES)) {
      expect(ERROR_HTTP_STATUS[code]).toBeGreaterThanOrEqual(400);
      expect(ERROR_HTTP_STATUS[code]).toBeLessThan(600);
    }
  });
});
