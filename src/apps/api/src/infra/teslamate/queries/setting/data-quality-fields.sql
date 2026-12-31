-- @scope carId,from,to
-- 数据质量：positions 关键字段非空计数（用于计算缺失率）
SELECT
  COUNT(*)::int AS total,
  COUNT(p.rated_battery_range_km)::int AS rated_range_non_null,
  COUNT(p.ideal_battery_range_km)::int AS ideal_range_non_null,
  COUNT(p.elevation)::int AS elevation_non_null,
  COUNT(p.tpms_pressure_fl)::int AS tpms_non_null,
  COUNT(p.power)::int AS power_non_null,
  COUNT(p.speed)::int AS speed_non_null,
  COUNT(p.battery_level)::int AS battery_level_non_null
FROM positions p
WHERE p.car_id = $1
  AND p.date >= $2
  AND p.date < $3;
