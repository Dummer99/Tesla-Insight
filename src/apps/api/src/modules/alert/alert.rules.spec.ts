import { describe, expect, it } from 'vitest';
import { evaluateAlertRules } from './alert.rules.js';
import type { AlertContext, ResolvedAlertRule } from './alert.types.js';

const NOW = new Date('2026-12-30T10:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

function rule(
  overrides: Partial<ResolvedAlertRule> & { code: ResolvedAlertRule['code'] },
): ResolvedAlertRule {
  const defaults: Record<string, Record<string, number>> = {
    LOW_BATTERY: { socPct: 20 },
    CHARGING_INCOMPLETE: { hours: 6 },
    LONG_PARKED: { days: 7 },
    SOH_DROP: { dropPct: 1 },
    MAINTENANCE_DUE: { leadDays: 7, leadKm: 500 },
    INSURANCE_EXPIRY: { leadDays: 30 },
    INSPECTION_EXPIRY: { leadDays: 30 },
  };
  return {
    enabled: true,
    threshold: defaults[overrides.code] ?? {},
    channels: ['in_app'],
    ...overrides,
  };
}

function context(overrides: Partial<AlertContext> = {}): AlertContext {
  return {
    carId: 1,
    now: NOW,
    latestSoc: 80,
    lastPositionAt: NOW,
    openChargeStart: null,
    lastDriveAt: new Date(NOW.getTime() - DAY),
    sohSeries: [],
    odometerKm: 19877,
    maintenance: [],
    ...overrides,
  };
}

describe('evaluateAlertRules', () => {
  it('triggers LOW_BATTERY only when SOC below threshold and not charging', () => {
    const rules = [rule({ code: 'LOW_BATTERY' })];
    expect(evaluateAlertRules(context({ latestSoc: 15 }), rules)).toHaveLength(1);
    expect(
      evaluateAlertRules(context({ latestSoc: 15, openChargeStart: NOW }), rules),
    ).toHaveLength(0);
    expect(evaluateAlertRules(context({ latestSoc: 25 }), rules)).toHaveLength(0);
  });

  it('respects enabled flag and custom thresholds', () => {
    expect(
      evaluateAlertRules(context({ latestSoc: 15 }), [
        rule({ code: 'LOW_BATTERY', enabled: false }),
      ]),
    ).toHaveLength(0);
    const strict = [rule({ code: 'LOW_BATTERY', threshold: { socPct: 30 } })];
    expect(evaluateAlertRules(context({ latestSoc: 25 }), strict)).toHaveLength(1);
  });

  it('triggers CHARGING_INCOMPLETE when open charging exceeds hours', () => {
    const rules = [rule({ code: 'CHARGING_INCOMPLETE' })];
    const started = new Date(NOW.getTime() - 10 * 60 * 60 * 1000);
    const result = evaluateAlertRules(context({ openChargeStart: started }), rules);
    expect(result).toHaveLength(1);
    expect(result[0]?.message).toContain('10');
    expect(
      evaluateAlertRules(context({ openChargeStart: new Date(NOW.getTime() - 3_600_000) }), rules),
    ).toHaveLength(0);
  });

  it('triggers LONG_PARKED after threshold days', () => {
    const rules = [rule({ code: 'LONG_PARKED' })];
    expect(
      evaluateAlertRules(context({ lastDriveAt: new Date(NOW.getTime() - 8 * DAY) }), rules),
    ).toHaveLength(1);
    expect(
      evaluateAlertRules(context({ lastDriveAt: new Date(NOW.getTime() - 2 * DAY) }), rules),
    ).toHaveLength(0);
    expect(evaluateAlertRules(context({ lastDriveAt: null }), rules)).toHaveLength(0);
  });

  it('triggers SOH_DROP on adjacent full-charge sample drop', () => {
    const rules = [rule({ code: 'SOH_DROP' })];
    const dropped = context({
      sohSeries: [
        { capturedAt: new Date(NOW.getTime() - 2 * DAY), sohPct: 97.8 },
        { capturedAt: new Date(NOW.getTime() - DAY), sohPct: 96.2 },
      ],
    });
    const result = evaluateAlertRules(dropped, rules);
    expect(result).toHaveLength(1);
    expect(result[0]?.message).toContain('1.6');
    const stable = context({
      sohSeries: [
        { capturedAt: new Date(NOW.getTime() - 2 * DAY), sohPct: 97.8 },
        { capturedAt: new Date(NOW.getTime() - DAY), sohPct: 97.5 },
      ],
    });
    expect(evaluateAlertRules(stable, rules)).toHaveLength(0);
  });

  it('triggers MAINTENANCE_DUE by due date or due odometer', () => {
    const rules = [rule({ code: 'MAINTENANCE_DUE' })];
    const byDate = context({
      maintenance: [
        {
          id: 1,
          type: 'maintenance',
          title: '更换空调滤芯',
          dueAt: new Date(NOW.getTime() + 3 * DAY),
          dueOdometerKm: null,
        },
      ],
    });
    expect(evaluateAlertRules(byDate, rules)).toHaveLength(1);
    const byOdometer = context({
      odometerKm: 19877,
      maintenance: [
        { id: 2, type: 'maintenance', title: '轮胎换位', dueAt: null, dueOdometerKm: 20000 },
      ],
    });
    expect(evaluateAlertRules(byOdometer, rules)).toHaveLength(1);
    const notDue = context({
      odometerKm: 19877,
      maintenance: [
        {
          id: 3,
          type: 'maintenance',
          title: '大保养',
          dueAt: new Date(NOW.getTime() + 60 * DAY),
          dueOdometerKm: 40000,
        },
      ],
    });
    expect(evaluateAlertRules(notDue, rules)).toHaveLength(0);
  });

  it('evaluates insurance and inspection expiry with severity', () => {
    const rules = [rule({ code: 'INSURANCE_EXPIRY' }), rule({ code: 'INSPECTION_EXPIRY' })];
    const ctx = context({
      maintenance: [
        {
          id: 1,
          type: 'insurance',
          title: '交强险',
          dueAt: new Date(NOW.getTime() + 20 * DAY),
          dueOdometerKm: null,
        },
        {
          id: 2,
          type: 'inspection',
          title: '年检',
          dueAt: new Date(NOW.getTime() - 2 * DAY),
          dueOdometerKm: null,
        },
        {
          id: 3,
          type: 'inspection',
          title: '远期年检',
          dueAt: new Date(NOW.getTime() + 90 * DAY),
          dueOdometerKm: null,
        },
      ],
    });
    const result = evaluateAlertRules(ctx, rules);
    expect(result.map((item) => item.ruleCode).sort()).toEqual([
      'INSPECTION_EXPIRY',
      'INSURANCE_EXPIRY',
    ]);
    expect(result.find((item) => item.ruleCode === 'INSURANCE_EXPIRY')?.severity).toBe('info');
    expect(result.find((item) => item.ruleCode === 'INSPECTION_EXPIRY')?.severity).toBe('warn');
  });
});
