-- @scope carId,from,to
-- 按 Asia/Shanghai 自然日聚合的行驶净耗电（kWh，放电为正、回收为负）：对行程内 positions.power 梯形积分，
-- 仅统计同一行程内相邻点且间隔 ≤ 60 s 的区间。
WITH ordered AS (
  SELECT
    p.date,
    p.power,
    p.drive_id,
    LAG(p.date) OVER (ORDER BY p.date, p.id) AS prev_date,
    LAG(p.power) OVER (ORDER BY p.date, p.id) AS prev_power,
    LAG(p.drive_id) OVER (ORDER BY p.date, p.id) AS prev_drive_id
  FROM positions p
  WHERE p.car_id = $1
    AND p.date >= $2
    AND p.date < $3
    AND p.drive_id IS NOT NULL
),
intervals AS (
  SELECT
    date_trunc('day', (date AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Shanghai')::date::text AS day,
    ((COALESCE(power, prev_power, 0) + COALESCE(prev_power, power, 0)) / 2.0)
      * EXTRACT(EPOCH FROM (date - prev_date)) / 3600.0 AS kwh
  FROM ordered
  WHERE prev_date IS NOT NULL
    AND drive_id = prev_drive_id
    AND EXTRACT(EPOCH FROM (date - prev_date)) > 0
    AND EXTRACT(EPOCH FROM (date - prev_date)) <= 60
)
SELECT
  day,
  COALESCE(SUM(kwh), 0)::float8 AS net_kwh
FROM intervals
GROUP BY day
ORDER BY day;
