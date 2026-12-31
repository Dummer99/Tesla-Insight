-- @scope carId
-- 车机软件版本（最近一次更新的版本号）
SELECT
  version,
  start_date AT TIME ZONE 'UTC' AS start_date_utc
FROM updates
WHERE car_id = $1
ORDER BY start_date DESC, id DESC
LIMIT 1;
