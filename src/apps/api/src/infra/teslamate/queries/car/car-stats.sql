-- @scope carId,from,to
-- 时间窗内的位置采样统计（数据起点 / 终点 / 采样量）
SELECT
  COUNT(*)::int AS position_count,
  MIN(date) AT TIME ZONE 'UTC' AS first_date_utc,
  MAX(date) AT TIME ZONE 'UTC' AS last_date_utc
FROM positions
WHERE car_id = $1
  AND date >= $2
  AND date < $3;
