import { describe, expect, it } from 'vitest';
import { resolveCostInfo } from './charging-cost.service.js';
import {
  bucketEnergyByHourSlot,
  computeTouCostForBuckets,
  computeTouCostForProcess,
  intervalsOverlap,
  matchGeofence,
  resolveHourlyRate,
  toShanghaiHourSlot,
  type TouGeofenceConfig,
  type TouPricingConfig,
  type TouRateRule,
} from './charging-cost.tou.js';

const HOME: TouGeofenceConfig = {
  id: 1,
  name: '家充',
  latitude: 34.253648,
  longitude: 120.165182,
  radiusM: 300,
  costPerUnit: null,
  sessionFee: null,
};

const NESTED: TouGeofenceConfig = {
  id: 2,
  name: '内圈',
  latitude: 34.253648,
  longitude: 120.165182,
  radiusM: 100,
  costPerUnit: null,
  sessionFee: null,
};

function rule(partial: Partial<TouRateRule> & Pick<TouRateRule, 'hourStart' | 'hourEnd' | 'rate'>) {
  return {
    id: 1,
    geofenceId: null,
    weekdayMask: 127,
    applyToDc: true,
    label: null,
    ...partial,
  } satisfies TouRateRule;
}

const GLOBAL_RULES: TouRateRule[] = [
  rule({ id: 1, hourStart: 0, hourEnd: 8, rate: 0.32, label: '谷' }),
  rule({ id: 2, hourStart: 8, hourEnd: 18, rate: 0.58, label: '平' }),
  rule({ id: 3, hourStart: 18, hourEnd: 24, rate: 0.92, label: '峰' }),
];

const CONFIG: TouPricingConfig = {
  geofences: [HOME],
  rules: GLOBAL_RULES,
  defaultRate: null,
};

/** 构造 UTC 时间戳（month 1-12） */
function utc(year: number, month: number, day: number, hour: number, minute = 0): number {
  return Date.UTC(year, month - 1, day, hour, minute);
}

describe('toShanghaiHourSlot', () => {
  it('UTC 17:30 跨日到上海次日 01:30，星期随之推进', () => {
    // 2026-12-30 为周三（weekdayBit=2）；+8h 后为周四 01:30（weekdayBit=3）
    expect(toShanghaiHourSlot(utc(2026, 12, 30, 17, 30))).toEqual({ hour: 1, weekdayBit: 3 });
  });

  it('UTC 16:00 跨日到上海 00:00', () => {
    // 2026-12-28 为周一（weekdayBit=0）；+8h 后为周二 00:00（weekdayBit=1）
    expect(toShanghaiHourSlot(utc(2026, 12, 28, 16, 0))).toEqual({ hour: 0, weekdayBit: 1 });
  });
});

describe('matchGeofence', () => {
  it('未提供位置或距离超出半径时返回 null', () => {
    expect(matchGeofence(null, [HOME])).toBeNull();
    expect(matchGeofence({ latitude: 34.4, longitude: 108.9 }, [HOME])).toBeNull();
  });

  it('命中围栏内取半径最小者', () => {
    const matched = matchGeofence({ latitude: 34.2537, longitude: 120.1652 }, [HOME, NESTED]);
    expect(matched?.id).toBe(2);
  });
});

describe('bucketEnergyByHourSlot', () => {
  it('按累计电量差分并归属上海本地小时', () => {
    // UTC 01:30 → 上海 09:30；UTC 02:10 → 上海 10:10
    const buckets = bucketEnergyByHourSlot([
      { timestampMs: utc(2026, 12, 30, 1, 30), energyAddedKwh: 2.5, isDc: false },
      { timestampMs: utc(2026, 12, 30, 2, 10), energyAddedKwh: 6.36, isDc: false },
      { timestampMs: utc(2026, 12, 30, 2, 20), energyAddedKwh: 6.36, isDc: false },
      { timestampMs: utc(2026, 12, 30, 2, 25), energyAddedKwh: null, isDc: false },
    ]);
    expect(buckets).toHaveLength(2);
    expect(buckets[0]).toMatchObject({ hour: 9, energyKwh: 2.5 });
    expect(buckets[1]?.hour).toBe(10);
    expect(buckets[1]?.energyKwh).toBeCloseTo(3.86, 6);
  });
});

describe('resolveHourlyRate', () => {
  const slot = { hour: 9, weekdayBit: 2 };

  it('优先级：围栏规则 > 围栏固定电价 > 全局规则 > 默认电价', () => {
    const geofenceWithFlat: TouGeofenceConfig = { ...HOME, costPerUnit: 0.5 };
    const geofenceRule = rule({
      id: 9,
      geofenceId: 1,
      hourStart: 8,
      hourEnd: 12,
      rate: 0.25,
      label: '家充谷',
    });
    const config: TouPricingConfig = {
      geofences: [geofenceWithFlat],
      rules: [geofenceRule, ...GLOBAL_RULES],
      defaultRate: 0.7,
    };

    expect(resolveHourlyRate(slot, false, geofenceWithFlat, config)).toEqual({
      rate: 0.25,
      label: '家充谷',
    });

    const flatOnly: TouPricingConfig = {
      geofences: [geofenceWithFlat],
      rules: GLOBAL_RULES,
      defaultRate: 0.7,
    };
    expect(resolveHourlyRate(slot, false, geofenceWithFlat, flatOnly)).toEqual({
      rate: 0.5,
      label: '围栏固定',
    });

    expect(resolveHourlyRate(slot, false, null, config)).toEqual({ rate: 0.58, label: '平' });

    const defaultOnly: TouPricingConfig = { geofences: [], rules: [], defaultRate: 0.7 };
    expect(resolveHourlyRate(slot, false, null, defaultOnly)).toEqual({
      rate: 0.7,
      label: '默认电价',
    });

    expect(
      resolveHourlyRate(slot, false, null, { geofences: [], rules: [], defaultRate: null }),
    ).toBeNull();
  });

  it('applyToDc=false 的规则不适用于直流充电，但仍适用于交流', () => {
    const rules: TouRateRule[] = [rule({ hourStart: 0, hourEnd: 24, rate: 0.4, applyToDc: false })];
    const config: TouPricingConfig = { geofences: [], rules, defaultRate: 0.9 };
    expect(resolveHourlyRate(slot, false, null, config)).toEqual({ rate: 0.4, label: '时段' });
    expect(resolveHourlyRate(slot, true, null, config)).toEqual({ rate: 0.9, label: '默认电价' });
  });

  it('weekdayMask 不匹配时跳过规则', () => {
    // slot.weekdayBit=2（周三）：仅周一生效的规则不命中
    const rules = [rule({ hourStart: 0, hourEnd: 24, rate: 0.4, weekdayMask: 0b0000001 })];
    const config: TouPricingConfig = { geofences: [], rules, defaultRate: 0.9 };
    expect(resolveHourlyRate(slot, false, null, config)).toEqual({ rate: 0.9, label: '默认电价' });
  });
});

describe('computeTouCostForProcess', () => {
  // 与真实 AC 家充样本同构：上海 09:47–10:49，累计 6.36 kWh
  const samples = [
    { timestampMs: utc(2026, 12, 30, 1, 47), energyAddedKwh: 0, isDc: false },
    { timestampMs: utc(2026, 12, 30, 2, 20), energyAddedKwh: 3.1, isDc: false },
    { timestampMs: utc(2026, 12, 30, 2, 49), energyAddedKwh: 6.36, isDc: false },
  ];

  it('全局分时规则：09–10 时归入平时 0.58，费用 3.69', () => {
    const result = computeTouCostForProcess({ samples, position: null, config: CONFIG });
    expect(result).not.toBeNull();
    expect(result?.amountYuan).toBe(3.69);
    expect(result?.sessionFeeYuan).toBe(0);
    expect(result?.matchedGeofenceId).toBeNull();
    expect(result?.breakdown).toEqual([
      { label: '平', energyKwh: 6.36, costYuan: 3.69, averageRate: 0.58 },
    ]);
  });

  it('SQL 聚合桶路径（生产口径）与采样路径结果一致', () => {
    const result = computeTouCostForBuckets({
      buckets: [
        { hour: 9, weekdayBit: 2, energyKwh: 3.1 },
        { hour: 10, weekdayBit: 2, energyKwh: 3.26 },
      ],
      isDc: false,
      position: null,
      config: CONFIG,
    });
    expect(result?.amountYuan).toBe(3.69);
    expect(result?.breakdown).toEqual([
      { label: '平', energyKwh: 6.36, costYuan: 3.69, averageRate: 0.58 },
    ]);
  });

  it('按过程权威总电量归一化桶电量（兼容 charges 累计基线非零）', () => {
    const result = computeTouCostForBuckets({
      buckets: [{ hour: 9, weekdayBit: 2, energyKwh: 13.5 }],
      isDc: false,
      position: null,
      config: CONFIG,
      expectedEnergyKwh: 6.36,
    });
    expect(result?.amountYuan).toBe(3.69);
    expect(result?.breakdown[0]?.energyKwh).toBe(6.36);
  });

  it('命中围栏：围栏规则优先并加收一次服务费', () => {
    const geofence: TouGeofenceConfig = { ...HOME, sessionFee: 5 };
    const config: TouPricingConfig = {
      geofences: [geofence],
      rules: [rule({ id: 5, geofenceId: 1, hourStart: 0, hourEnd: 24, rate: 0.3, label: '家充' })],
      defaultRate: null,
    };
    const result = computeTouCostForProcess({
      samples,
      position: { latitude: 34.2537, longitude: 120.1652 },
      config,
    });
    expect(result?.matchedGeofenceId).toBe(1);
    expect(result?.sessionFeeYuan).toBe(5);
    // 6.36 × 0.3 = 1.908 → 1.91；加服务费 6.91
    expect(result?.amountYuan).toBe(6.91);
    expect(result?.breakdown[0]?.label).toBe('家充');
  });

  it('跨价段时按各小时电量聚合拆分', () => {
    const crossMidnight = [
      { timestampMs: utc(2026, 12, 30, 15, 30), energyAddedKwh: 4, isDc: false }, // 上海 23:30 峰
      { timestampMs: utc(2026, 12, 30, 16, 30), energyAddedKwh: 10, isDc: false }, // 上海次日 00:30 谷
    ];
    const result = computeTouCostForProcess({
      samples: crossMidnight,
      position: null,
      config: CONFIG,
    });
    expect(result?.amountYuan).toBe(round(4 * 0.92 + 6 * 0.32));
    expect(result?.breakdown.map((item) => item.label).sort()).toEqual(['峰', '谷']);
  });

  it('任一时段无法定价时返回 null', () => {
    const config: TouPricingConfig = {
      geofences: [],
      rules: [rule({ hourStart: 0, hourEnd: 8, rate: 0.32 })],
      defaultRate: null,
    };
    expect(computeTouCostForProcess({ samples, position: null, config })).toBeNull();
  });

  it('无电量或无样本返回 null', () => {
    expect(
      computeTouCostForProcess({
        samples: [{ timestampMs: utc(2026, 12, 30, 1, 0), energyAddedKwh: 0, isDc: false }],
        position: null,
        config: CONFIG,
      }),
    ).toBeNull();
    expect(computeTouCostForProcess({ samples: [], position: null, config: CONFIG })).toBeNull();
  });
});

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

describe('intervalsOverlap', () => {
  it('半开区间重叠判断', () => {
    expect(intervalsOverlap(0, 8, 8, 18)).toBe(false);
    expect(intervalsOverlap(0, 9, 8, 18)).toBe(true);
    expect(intervalsOverlap(18, 24, 0, 8)).toBe(false);
  });
});

describe('resolveCostInfo 费用来源优先级', () => {
  const empty = {
    appOverrideCost: null,
    teslamateOverrideCost: null,
    appTouCost: null,
    touCost: null,
    baseCost: null,
  };

  it('app 覆盖 > TeslaMate 覆盖 > 应用 TOU > TeslaMate TOU > 原生费用', () => {
    expect(
      resolveCostInfo({ ...empty, appOverrideCost: 10, teslamateOverrideCost: 20, appTouCost: 30 }),
    ).toEqual({ amountYuan: 10, source: 'override', reason: null });
    expect(resolveCostInfo({ ...empty, teslamateOverrideCost: 20, appTouCost: 30 })).toEqual({
      amountYuan: 20,
      source: 'teslamate_override',
      reason: null,
    });
    expect(resolveCostInfo({ ...empty, appTouCost: 30, touCost: 40, baseCost: 50 })).toEqual({
      amountYuan: 30,
      source: 'app_tou',
      reason: null,
    });
    expect(resolveCostInfo({ ...empty, touCost: 40, baseCost: 50 })).toEqual({
      amountYuan: 40,
      source: 'tou',
      reason: null,
    });
    expect(resolveCostInfo({ ...empty, baseCost: 50 })).toEqual({
      amountYuan: 50,
      source: 'teslamate',
      reason: null,
    });
    expect(resolveCostInfo(empty)).toEqual({
      amountYuan: null,
      source: null,
      reason: 'RATE_NOT_CONFIGURED',
    });
  });
});
