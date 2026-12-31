-- @scope carId,from,to
-- 物化快照：按 Asia/Shanghai 自然日聚合行程与充电（只读；由同步任务写入 app.mv_daily_stats，ADR-0015）
-- 参数：$1 car_id, $2 from(UTC timestamp), $3 to(UTC timestamp, 半开区间)
WITH drive_days AS (
  SELECT
    TO_CHAR(d.start_date + interval '8 hours', 'YYYY-MM-DD') AS day,
    COUNT(*)::int AS trips,
    COALESCE(SUM(d.distance), 0)::float8 AS km,
    COALESCE(SUM(d.duration_min), 0)::int AS minutes
  FROM drives d
  WHERE d.car_id = $1
    AND d.start_date >= $2
    AND d.start_date < $3
  GROUP BY 1
),
charge_days AS (
  SELECT
    TO_CHAR(cp.start_date + interval '8 hours', 'YYYY-MM-DD') AS day,
    COUNT(*)::int AS charge_count,
    COALESCE(SUM(cp.charge_energy_added), 0)::float8 AS energy,
    COUNT(*) FILTER (
      WHERE EXISTS (
        SELECT 1 FROM charges c
        WHERE c.charging_process_id = cp.id AND c.fast_charger_present
      )
    )::int AS dc_count
  FROM charging_processes cp
  WHERE cp.car_id = $1
    AND cp.start_date >= $2
    AND cp.start_date < $3
  GROUP BY 1
)
SELECT
  COALESCE(d.day, c.day) AS day,
  COALESCE(d.trips, 0)::int AS trips,
  COALESCE(d.km, 0)::float8 AS distance_km,
  COALESCE(d.minutes, 0)::int AS drive_minutes,
  COALESCE(c.charge_count, 0)::int AS charge_count,
  COALESCE(c.energy, 0)::float8 AS charge_energy_kwh,
  COALESCE(c.dc_count, 0)::int AS dc_count
FROM drive_days d
FULL OUTER JOIN charge_days c ON d.day = c.day
ORDER BY day ASC;
