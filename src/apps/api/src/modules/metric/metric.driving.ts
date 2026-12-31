import {
  DRIVING_EVENT_CONFIRM_SAMPLES,
  DRIVING_SCORE_WEIGHTS,
  HARD_ACCEL_G,
  HARD_BRAKE_G,
  MAX_ACCEL_SAMPLE_GAP_S,
  OVERSPEED_KMH,
} from '@tesla-insight/shared';
import { roundTo } from '../../common/utils/index.js';

export const GRAVITY_MPS2 = 9.80665;

export interface DrivingSpeedSample {
  timeSec: number;
  speedKmh: number | null;
  latitude?: number;
  longitude?: number | null;
}

export interface DetectedDrivingEvent {
  kind: 'accel' | 'brake';
  timeSec: number;
  speedKmh: number;
  accelG: number;
  latitude: number | null;
  longitude: number | null;
}

export interface DrivingDetectionResult {
  events: DetectedDrivingEvent[];
  hardAccelCount: number;
  hardBrakeCount: number;
  movingSec: number;
  overspeedSec: number;
  idleSec: number;
}

/** 3 点中值平滑（仅纳入与当前点间隔 ≤ MAX_ACCEL_SAMPLE_GAP_S 的有效速度），抑制 GPS 单点跳变（ADR-0016） */
export function smoothSpeeds(samples: readonly DrivingSpeedSample[]): Array<number | null> {
  return samples.map((current, index) => {
    if (current.speedKmh === null) return null;
    const values: number[] = [current.speedKmh];
    for (const neighborIndex of [index - 1, index + 1]) {
      const neighbor = samples[neighborIndex];
      if (!neighbor || neighbor.speedKmh === null) continue;
      if (Math.abs(neighbor.timeSec - current.timeSec) > MAX_ACCEL_SAMPLE_GAP_S) continue;
      values.push(neighbor.speedKmh);
    }
    values.sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    if (values.length % 2 === 1) return values[middle] as number;
    return ((values[middle - 1] as number) + (values[middle] as number)) / 2;
  });
}

/**
 * 驾驶事件识别（纯函数参考实现；服务端对全量原始采样用等价 SQL 聚合，阈值共用 shared 常量，见 ADR-0006 / ADR-0016）：
 * - 速度先做 3 点中值平滑（相邻点间隔 > MAX_ACCEL_SAMPLE_GAP_S(10s) 不参与平滑），间隔 > 10s 的区间剔除并打断事件连续性；
 * - 加速度 > HARD_ACCEL_G(0.3g) 记为急加速、< -HARD_BRAKE_G(0.35g) 记为急刹；
 * - 连续 DRIVING_EVENT_CONFIRM_SAMPLES(2) 个同向超阈值采样才确认为一次事件（确认点记录事件，同段不重复计数）；
 * - 超速：speed > OVERSPEED_KMH（原始速度）；怠速：speed = 0；分母为有效区间总时长 movingSec。
 */
export function detectDrivingEvents(
  samples: readonly DrivingSpeedSample[],
): DrivingDetectionResult {
  let movingSec = 0;
  let overspeedSec = 0;
  let idleSec = 0;
  let hardAccelCount = 0;
  let hardBrakeCount = 0;
  let runDir: 0 | 1 | -1 = 0;
  let runLength = 0;
  const events: DetectedDrivingEvent[] = [];
  const smoothed = smoothSpeeds(samples);

  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1];
    const current = samples[index];
    if (!previous || !current) continue;

    const dt = current.timeSec - previous.timeSec;
    if (!(dt > 0) || dt > MAX_ACCEL_SAMPLE_GAP_S) {
      runDir = 0;
      runLength = 0;
      continue;
    }
    if (current.speedKmh === null) {
      runDir = 0;
      runLength = 0;
      continue;
    }

    movingSec += dt;
    if (current.speedKmh > OVERSPEED_KMH) overspeedSec += dt;
    if (current.speedKmh === 0) idleSec += dt;

    const currentSpeed = smoothed[index];
    const previousSpeed = smoothed[index - 1];
    if (
      currentSpeed === null ||
      currentSpeed === undefined ||
      previousSpeed === null ||
      previousSpeed === undefined
    ) {
      runDir = 0;
      runLength = 0;
      continue;
    }

    const accelMps2 = (currentSpeed - previousSpeed) / 3.6 / dt;
    const accelG = accelMps2 / GRAVITY_MPS2;

    let dir: 0 | 1 | -1 = 0;
    if (accelG > HARD_ACCEL_G) dir = 1;
    else if (accelG < -HARD_BRAKE_G) dir = -1;

    if (dir === 0) {
      runDir = 0;
      runLength = 0;
      continue;
    }
    if (dir === runDir) {
      runLength += 1;
    } else {
      runDir = dir;
      runLength = 1;
    }
    if (runLength === DRIVING_EVENT_CONFIRM_SAMPLES) {
      if (dir === 1) hardAccelCount += 1;
      else hardBrakeCount += 1;
      events.push({
        kind: dir === 1 ? 'accel' : 'brake',
        timeSec: current.timeSec,
        speedKmh: current.speedKmh,
        accelG: roundTo(accelG, 2),
        latitude: current.latitude ?? null,
        longitude: current.longitude ?? null,
      });
    }
  }

  return { events, hardAccelCount, hardBrakeCount, movingSec, overspeedSec, idleSec };
}

/** 超速时长占比 driving.overspeed_ratio：超速时长 / 有效行驶时长（%，1 位） */
export function computeOverspeedRatio(overspeedSec: number, movingSec: number): number | null {
  if (!(movingSec > 0)) return null;
  return roundTo((overspeedSec / movingSec) * 100, 1);
}

/** 怠速时长占比：怠速时长 / 有效行驶时长（%，1 位） */
export function computeIdleRatio(idleSec: number, movingSec: number): number | null {
  if (!(movingSec > 0)) return null;
  return roundTo((idleSec / movingSec) * 100, 1);
}

export interface DrivingScoreInput {
  hardAccelCount: number;
  hardBrakeCount: number;
  overspeedRatioPct: number | null;
  idleRatioPct: number | null;
}

/**
 * 驾驶评分 driving.score：100 − (急加速×2 + 急刹×3 + 超速占比×50 + 怠速占比×20)，下限 0（整数）。
 * 占比按 0..1 小数代入权重。
 */
export function computeDrivingScore(input: DrivingScoreInput): number {
  const weights = DRIVING_SCORE_WEIGHTS;
  const penalty =
    input.hardAccelCount * weights.hardAccel +
    input.hardBrakeCount * weights.hardBrake +
    ((input.overspeedRatioPct ?? 0) / 100) * weights.overspeedRatio +
    ((input.idleRatioPct ?? 0) / 100) * weights.idleRatio;
  return Math.max(0, Math.round(100 - penalty));
}
