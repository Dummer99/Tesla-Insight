-- @scope carId,from,to
-- 最近一条位置采样（最后已知状态）。必须带时间窗，走 (car_id, date) 索引倒序取 1 条。
SELECT
  date AT TIME ZONE 'UTC' AS date_utc,
  latitude,
  longitude,
  speed,
  power,
  battery_level,
  usable_battery_level,
  rated_battery_range_km,
  ideal_battery_range_km,
  est_battery_range_km,
  odometer,
  outside_temp,
  inside_temp,
  elevation,
  is_climate_on
FROM positions
WHERE car_id = $1
  AND date >= $2
  AND date < $3
ORDER BY date DESC, id DESC
LIMIT 1;
