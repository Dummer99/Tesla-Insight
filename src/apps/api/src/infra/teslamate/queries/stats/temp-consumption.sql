-- @scope carId,from,to
-- 温度区间能耗（只读聚合，ADR-0006/0010）：按行程对 positions.power 做梯形积分求净耗电（放电为正、回收已抵扣），
-- 以 drives.outside_temp_avg 分桶（<0 / 0–10 / 10–20 / 20–30 / ≥30 °C）。口径与 energy.display / energy.consumption 一致。
-- 参数：$1 car_id, $2 from(UTC timestamp), $3 to(UTC timestamp, 半开区间；内部 +6h 覆盖跨边界行程尾部)
WITH drive_energy AS (
  SELECT
    s.drive_id,
    COALESCE(
      SUM(
        ((COALESCE(s.power, s.prev_power, 0) + COALESCE(s.prev_power, s.power, 0)) / 2.0)
          * EXTRACT(EPOCH FROM (s.date - s.prev_date)) / 3600.0
      ) FILTER (
        WHERE s.prev_date IS NOT NULL
          AND EXTRACT(EPOCH FROM (s.date - s.prev_date)) > 0
          AND EXTRACT(EPOCH FROM (s.date - s.prev_date)) <= 60
      ),
      0
    )::float8 AS energy_kwh
  FROM (
    SELECT
      p.drive_id,
      p.date,
      p.power,
      LAG(p.date) OVER (PARTITION BY p.drive_id ORDER BY p.date, p.id) AS prev_date,
      LAG(p.power) OVER (PARTITION BY p.drive_id ORDER BY p.date, p.id) AS prev_power
    FROM positions p
    JOIN drives d ON d.id = p.drive_id AND d.car_id = $1
    WHERE p.car_id = $1
      AND p.drive_id IS NOT NULL
      AND p.date >= $2
      AND p.date < $3::timestamp + interval '6 hours'
  ) s
  GROUP BY s.drive_id
)
SELECT
  CASE
    WHEN d.outside_temp_avg < 0 THEN 'lt0'
    WHEN d.outside_temp_avg < 10 THEN '0_10'
    WHEN d.outside_temp_avg < 20 THEN '10_20'
    WHEN d.outside_temp_avg < 30 THEN '20_30'
    ELSE 'ge30'
  END AS bucket,
  COUNT(*)::int AS trips,
  COALESCE(SUM(d.distance), 0)::float8 AS total_km,
  COALESCE(SUM(e.energy_kwh), 0)::float8 AS total_energy_kwh
FROM drives d
JOIN drive_energy e ON e.drive_id = d.id
WHERE d.car_id = $1
  AND d.start_date >= $2
  AND d.start_date < $3
  AND d.distance >= 0.1
  AND d.outside_temp_avg IS NOT NULL
GROUP BY bucket
ORDER BY bucket;
