-- @scope carId
-- 常去地点：按行程起终点地址聚合到访次数与里程（围栏未配置时的替代口径）
-- 参数：$1 car_id, $2 limit
WITH visits AS (
  SELECT d.start_address_id AS address_id, d.distance AS km
  FROM drives d
  WHERE d.car_id = $1 AND d.start_address_id IS NOT NULL
  UNION ALL
  SELECT d.end_address_id AS address_id, d.distance AS km
  FROM drives d
  WHERE d.car_id = $1 AND d.end_address_id IS NOT NULL
)
SELECT
  v.address_id,
  COUNT(*)::int AS visits,
  COALESCE(ROUND(SUM(v.km)::numeric, 1), 0)::float8 AS total_km,
  a.name,
  a.road,
  a.city,
  a.county,
  a.display_name,
  a.latitude::float8 AS latitude,
  a.longitude::float8 AS longitude
FROM visits v
JOIN addresses a ON a.id = v.address_id
GROUP BY v.address_id, a.id
ORDER BY visits DESC, total_km DESC
LIMIT $2;
