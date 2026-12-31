-- @scope carId
-- 充电地图：按充电地点聚合到访次数与充入电量
-- 参数：$1 car_id, $2 limit
SELECT
  COALESCE(a.name, a.road, a.county, a.city, '未知地点') AS location,
  COUNT(*)::int AS sessions,
  COALESCE(ROUND(SUM(cp.charge_energy_added)::numeric, 2), 0)::float8 AS energy_kwh,
  MAX(a.latitude)::float8 AS latitude,
  MAX(a.longitude)::float8 AS longitude
FROM charging_processes cp
LEFT JOIN addresses a ON a.id = cp.address_id
WHERE cp.car_id = $1
GROUP BY a.id, 1
ORDER BY sessions DESC, energy_kwh DESC
LIMIT $2;
