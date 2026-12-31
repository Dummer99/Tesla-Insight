-- @scope carId,from,to
-- 时间窗内行驶净耗电（kWh，放电为正、回收为负）：对行程内的 positions.power 做梯形积分，
-- 只统计同一行程内相邻点且间隔 ≤ 60 s 的区间。
WITH ordered AS (
  SELECT
    p.drive_id,
    p.date,
    p.power,
    LAG(p.date) OVER (ORDER BY p.date, p.id) AS prev_date,
    LAG(p.power) OVER (ORDER BY p.date, p.id) AS prev_power,
    LAG(p.drive_id) OVER (ORDER BY p.date, p.id) AS prev_drive_id
  FROM positions p
  WHERE p.car_id = $1
    AND p.date >= $2
    AND p.date < $3
    AND p.drive_id IS NOT NULL
)
SELECT
  COALESCE(
    SUM(
      ((COALESCE(power, prev_power, 0) + COALESCE(prev_power, power, 0)) / 2.0)
        * EXTRACT(EPOCH FROM (date - prev_date)) / 3600.0
    ) FILTER (
      WHERE prev_date IS NOT NULL
        AND drive_id = prev_drive_id
        AND EXTRACT(EPOCH FROM (date - prev_date)) > 0
        AND EXTRACT(EPOCH FROM (date - prev_date)) <= 60
    ),
    0
  )::float8 AS net_energy_kwh
FROM ordered;
