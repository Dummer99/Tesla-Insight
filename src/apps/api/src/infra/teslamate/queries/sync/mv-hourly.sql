-- @scope carId,from,to
-- 物化快照：按 Asia/Shanghai 日 × 小时聚合行程与充电（只读；由同步任务写入 app.mv_hourly_stats，ADR-0015）
-- 参数：$1 car_id, $2 from(UTC timestamp), $3 to(UTC timestamp, 半开区间)
WITH drive_hours AS (
  SELECT
    TO_CHAR(d.start_date + interval '8 hours', 'YYYY-MM-DD') AS day,
    EXTRACT(HOUR FROM (d.start_date + interval '8 hours'))::int AS hour,
    COUNT(*)::int AS trip_count,
    COALESCE(SUM(d.distance), 0)::float8 AS km
  FROM drives d
  WHERE d.car_id = $1
    AND d.start_date >= $2
    AND d.start_date < $3
  GROUP BY 1, 2
),
charge_hours AS (
  SELECT
    TO_CHAR(cp.start_date + interval '8 hours', 'YYYY-MM-DD') AS day,
    EXTRACT(HOUR FROM (cp.start_date + interval '8 hours'))::int AS hour,
    COUNT(*)::int AS charge_count,
    COALESCE(SUM(cp.charge_energy_added), 0)::float8 AS charge_energy_kwh
  FROM charging_processes cp
  WHERE cp.car_id = $1
    AND cp.start_date >= $2
    AND cp.start_date < $3
  GROUP BY 1, 2
)
SELECT
  COALESCE(d.day, c.day) AS day,
  COALESCE(d.hour, c.hour)::int AS hour,
  COALESCE(d.trip_count, 0)::int AS trip_count,
  COALESCE(d.km, 0)::float8 AS distance_km,
  COALESCE(c.charge_count, 0)::int AS charge_count,
  COALESCE(c.charge_energy_kwh, 0)::float8 AS charge_energy_kwh
FROM drive_hours d
FULL OUTER JOIN charge_hours c ON d.day = c.day AND d.hour = c.hour
ORDER BY day ASC, hour ASC;
