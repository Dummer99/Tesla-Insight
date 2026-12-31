-- @scope carId,from,to,driveIds
-- 按行程对 positions.power 做梯形积分（相邻点间隔 ≤ 60 s 才计入），返回净耗电量（kWh，放电为正、回收已抵扣）。
-- 参数：$1 car_id, $2 from, $3 to, $4 drive_id 数组
WITH ordered AS (
  SELECT
    p.drive_id,
    p.date,
    p.power,
    LAG(p.date) OVER (PARTITION BY p.drive_id ORDER BY p.date, p.id) AS prev_date,
    LAG(p.power) OVER (PARTITION BY p.drive_id ORDER BY p.date, p.id) AS prev_power
  FROM positions p
  WHERE p.car_id = $1
    AND p.date >= $2
    AND p.date < $3
    AND p.drive_id = ANY($4::int[])
)
SELECT
  drive_id,
  COALESCE(
    SUM(
      ((COALESCE(power, prev_power, 0) + COALESCE(prev_power, power, 0)) / 2.0)
        * EXTRACT(EPOCH FROM (date - prev_date)) / 3600.0
    ) FILTER (
      WHERE prev_date IS NOT NULL
        AND EXTRACT(EPOCH FROM (date - prev_date)) > 0
        AND EXTRACT(EPOCH FROM (date - prev_date)) <= 60
    ),
    0
  )::float8 AS energy_kwh
FROM ordered
GROUP BY drive_id;
