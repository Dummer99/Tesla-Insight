export interface LttbInputPoint {
  x: number;
  y: number;
}

/**
 * LTTB（Largest-Triangle-Three-Buckets）降采样（规范 §5.7 曲线图）。
 * 返回保留点在原序列中的下标（升序），数量 ≤ threshold；始终保留首尾点。
 */
export function lttbIndices(points: readonly LttbInputPoint[], threshold: number): number[] {
  const length = points.length;
  if (threshold >= length || threshold < 3) {
    return points.map((_, index) => index);
  }

  const sampled: number[] = [0];
  const bucketSize = (length - 2) / (threshold - 2);
  let anchor = 0;

  for (let bucket = 0; bucket < threshold - 2; bucket += 1) {
    // 下一个桶的平均点（作为三角形第三个顶点）
    const nextStart = Math.floor((bucket + 1) * bucketSize) + 1;
    const nextEnd = Math.min(Math.floor((bucket + 2) * bucketSize) + 1, length);
    let avgX = 0;
    let avgY = 0;
    for (let i = nextStart; i < nextEnd; i += 1) {
      const point = points[i];
      if (point) {
        avgX += point.x;
        avgY += point.y;
      }
    }
    const nextCount = Math.max(1, nextEnd - nextStart);
    avgX /= nextCount;
    avgY /= nextCount;

    const rangeStart = Math.floor(bucket * bucketSize) + 1;
    const rangeEnd = Math.floor((bucket + 1) * bucketSize) + 1;
    const anchorPoint = points[anchor] ?? { x: 0, y: 0 };

    let maxArea = -1;
    let maxIndex = rangeStart;
    for (let i = rangeStart; i < rangeEnd; i += 1) {
      const point = points[i];
      if (!point) continue;
      const area = Math.abs(
        (anchorPoint.x - avgX) * (point.y - anchorPoint.y) -
          (anchorPoint.x - point.x) * (avgY - anchorPoint.y),
      );
      if (area > maxArea) {
        maxArea = area;
        maxIndex = i;
      }
    }
    sampled.push(maxIndex);
    anchor = maxIndex;
  }

  sampled.push(length - 1);
  return sampled;
}
