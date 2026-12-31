-- @scope carId,from,to
-- 全量轨迹热力：按 0.002°（约 200 m）网格聚合位置采样密度（WGS84）
-- 参数：$1 car_id, $2 from, $3 to, $4 最大网格数（≤ 2000）
WITH cells AS (
  SELECT
    (FLOOR(p.latitude::float8 / 0.002) + 0.5) * 0.002 AS latitude,
    (FLOOR(p.longitude::float8 / 0.002) + 0.5) * 0.002 AS longitude,
    COUNT(*)::int AS samples,
    AVG(p.speed)::float8 AS avg_speed
  FROM positions p
  WHERE p.car_id = $1
    AND p.date >= $2
    AND p.date < $3
    AND p.latitude IS NOT NULL
    AND p.longitude IS NOT NULL
  GROUP BY 1, 2
)
SELECT
  latitude,
  longitude,
  samples,
  avg_speed
FROM cells
ORDER BY samples DESC, latitude ASC, longitude ASC
LIMIT $4;
