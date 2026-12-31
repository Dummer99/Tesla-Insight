-- @scope carId,from,to
-- 行程列表总数与汇总；$4 max_distance_km、$5 标签 drive_id 数组、$6 关键词 LIKE 模式与列表筛选条件保持一致
SELECT
  COUNT(*)::int AS total,
  COALESCE(SUM(d.distance), 0)::float8 AS total_km,
  COALESCE(SUM(d.duration_min), 0)::int AS total_minutes
FROM drives d
LEFT JOIN addresses sa ON sa.id = d.start_address_id
LEFT JOIN addresses ea ON ea.id = d.end_address_id
WHERE d.car_id = $1
  AND d.start_date >= $2
  AND d.start_date < $3
  AND ($4::float8 IS NULL OR d.distance < $4::float8)
  AND ($5::int[] IS NULL OR d.id = ANY($5::int[]))
  AND (
    $6::text IS NULL
    OR CONCAT_WS(
      ' ',
      sa.name, sa.road, sa.city, sa.county, sa.display_name,
      ea.name, ea.road, ea.city, ea.county, ea.display_name,
      d.id::text
    ) ILIKE $6::text ESCAPE '\'
  );
