-- @scope carId,from,to
-- 时间窗内行程汇总：行程数、总里程、总时长、累计爬升/下降、最高车速、平均车外温度
SELECT
  COUNT(*)::int AS trips,
  COALESCE(SUM(d.distance), 0)::float8 AS total_km,
  COALESCE(SUM(d.duration_min), 0)::int AS total_minutes,
  COALESCE(SUM(d.ascent), 0)::int AS total_ascent_m,
  COALESCE(SUM(d.descent), 0)::int AS total_descent_m,
  COALESCE(MAX(d.speed_max), 0)::int AS max_speed_kmh,
  ROUND(AVG(d.outside_temp_avg)::numeric, 1)::float8 AS avg_outside_temp_c
FROM drives d
WHERE d.car_id = $1
  AND d.start_date >= $2
  AND d.start_date < $3;
