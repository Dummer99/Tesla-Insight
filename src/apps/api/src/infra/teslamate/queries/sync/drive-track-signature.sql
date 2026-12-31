-- @scope carId,driveId
-- 行程轨迹预计算签名（只读）：定位点数 + 最大 position id + 最后定位时间；任一变化即需重算（ADR-0015）
-- 参数：$1 car_id, $2 drive_id
SELECT
  COUNT(*)::int AS position_count,
  COALESCE(MAX(p.id), 0)::int AS max_position_id,
  MAX(p.date AT TIME ZONE 'UTC') AS last_position_utc
FROM positions p
WHERE p.car_id = $1
  AND p.drive_id = $2;
