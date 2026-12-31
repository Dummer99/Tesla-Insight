import { describe, expect, it } from 'vitest';
import {
  SWIPE_AXIS_RATIO,
  SWIPE_MAX_DURATION_MS,
  SWIPE_MIN_DISTANCE_PX,
  detectSwipeDirection,
} from './use-swipe-tabs';

describe('detectSwipeDirection', () => {
  it('returns next for a fast left swipe', () => {
    expect(detectSwipeDirection({ x: 280, y: 400, t: 0 }, { x: 200, y: 410, t: 220 })).toBe('next');
  });

  it('returns prev for a fast right swipe', () => {
    expect(detectSwipeDirection({ x: 80, y: 400, t: 0 }, { x: 170, y: 395, t: 200 })).toBe('prev');
  });

  it('ignores short horizontal movement below threshold', () => {
    expect(
      detectSwipeDirection(
        { x: 200, y: 400, t: 0 },
        { x: 200 - (SWIPE_MIN_DISTANCE_PX - 1), y: 400, t: 150 },
      ),
    ).toBeNull();
  });

  it('ignores diagonal gestures dominated by vertical scroll', () => {
    const dx = -90;
    const dy = Math.abs(dx) / SWIPE_AXIS_RATIO + 5;
    expect(
      detectSwipeDirection({ x: 300, y: 500, t: 0 }, { x: 300 + dx, y: 500 - dy, t: 200 }),
    ).toBeNull();
  });

  it('ignores slow drags longer than max duration', () => {
    expect(
      detectSwipeDirection(
        { x: 300, y: 400, t: 0 },
        { x: 180, y: 400, t: SWIPE_MAX_DURATION_MS + 1 },
      ),
    ).toBeNull();
  });

  it('ignores vertical swipes', () => {
    expect(detectSwipeDirection({ x: 200, y: 500, t: 0 }, { x: 205, y: 380, t: 180 })).toBeNull();
  });
});
