-- @scope carId,from,to
-- 按 Asia/Shanghai 自然日切分的每日里程与平均车外温度（UTC 墙上时间 → timestamptz → 上海本地日）
SELECT
  date_trunc('day', (d.start_date AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date::text AS day,
  COALESCE(SUM(d.distance), 0)::float8 AS km,
  ROUND(AVG(d.outside_temp_avg)::numeric, 1)::float8 AS avg_temp_c
FROM drives d
WHERE d.car_id = $1
  AND d.start_date >= $2
  AND d.start_date < $3
GROUP BY 1
ORDER BY 1;
