-- @scope carId
-- 行政区足迹：按行程起点地址的区县（缺失回落城市）统计到访次数与里程
-- 参数：$1 car_id, $2 limit
SELECT
  COALESCE(a.county, a.city, '未知区域') AS region,
  a.city,
  COUNT(*)::int AS trips,
  COALESCE(ROUND(SUM(d.distance)::numeric, 1), 0)::float8 AS km
FROM drives d
JOIN addresses a ON a.id = d.start_address_id
WHERE d.car_id = $1
GROUP BY 1, 2
ORDER BY trips DESC, km DESC
LIMIT $2;
