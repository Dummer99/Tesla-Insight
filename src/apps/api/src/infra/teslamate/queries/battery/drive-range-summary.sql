-- @scope carId
-- 续航达成率输入：仅统计起止额定续航齐全且表显下降为正、距离 ≥ 0.1 km 的行程
SELECT
  COUNT(*)::int AS trips_total,
  COUNT(*) FILTER (
    WHERE d.start_rated_range_km IS NOT NULL AND d.end_rated_range_km IS NOT NULL
  )::int AS trips_with_range,
  COALESCE(
    SUM(d.distance) FILTER (
      WHERE d.start_rated_range_km IS NOT NULL
        AND d.end_rated_range_km IS NOT NULL
        AND d.start_rated_range_km > d.end_rated_range_km
        AND d.distance >= 0.1
    ),
    0
  )::float8 AS actual_km,
  COALESCE(
    SUM(d.start_rated_range_km - d.end_rated_range_km) FILTER (
      WHERE d.start_rated_range_km IS NOT NULL
        AND d.end_rated_range_km IS NOT NULL
        AND d.start_rated_range_km > d.end_rated_range_km
        AND d.distance >= 0.1
    ),
    0
  )::float8 AS rated_drop_km,
  COUNT(*) FILTER (
    WHERE d.start_rated_range_km IS NOT NULL
      AND d.end_rated_range_km IS NOT NULL
      AND d.start_rated_range_km > d.end_rated_range_km
      AND d.distance >= 0.1
  )::int AS trips_used
FROM drives d
WHERE d.car_id = $1;
