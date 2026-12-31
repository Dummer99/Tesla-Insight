-- @scope carId
-- 停留点候选地址（只读）：按行程终点地址聚合到访次数与停留时长（到下一次行程开始），供服务层坐标聚类。
-- 参数：$1 car_id, $2 limit
WITH stays AS (
  SELECT
    d.id,
    d.end_address_id AS address_id,
    d.end_date,
    LEAD(d.start_date) OVER (ORDER BY d.start_date, d.id) AS next_start
  FROM drives d
  WHERE d.car_id = $1
    AND d.end_date IS NOT NULL
    AND d.end_address_id IS NOT NULL
)
SELECT
  s.address_id,
  COUNT(*)::int AS visits,
  COALESCE(
    SUM(GREATEST(EXTRACT(EPOCH FROM (s.next_start - s.end_date)), 0)),
    0
  )::float8 AS dwell_sec,
  a.name,
  a.road,
  a.city,
  a.county,
  a.display_name,
  a.latitude::float8 AS latitude,
  a.longitude::float8 AS longitude
FROM stays s
JOIN addresses a ON a.id = s.address_id
WHERE a.latitude IS NOT NULL AND a.longitude IS NOT NULL
GROUP BY s.address_id, a.id
ORDER BY visits DESC, dwell_sec DESC
LIMIT $2;
