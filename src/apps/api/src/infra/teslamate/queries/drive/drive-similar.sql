-- @scope carId,driveId
-- 同路线历史（只读）：与源行程共享起点或终点地址；起终点完全一致（same_route）优先，其次按时间倒序。
-- 参数：$1 car_id, $2 源 drive_id, $3 limit
WITH src AS (
  SELECT
    id,
    start_address_id,
    end_address_id
  FROM drives
  WHERE car_id = $1
    AND id = $2
)
SELECT
  d.id,
  d.car_id,
  d.start_date AT TIME ZONE 'UTC' AS start_date_utc,
  d.end_date AT TIME ZONE 'UTC' AS end_date_utc,
  d.distance,
  d.duration_min,
  d.speed_max,
  d.power_max,
  d.power_min,
  d.start_km,
  d.end_km,
  d.ascent,
  d.descent,
  d.outside_temp_avg,
  d.start_rated_range_km,
  d.end_rated_range_km,
  sa.name AS start_address_name,
  sa.road AS start_address_road,
  sa.city AS start_address_city,
  sa.county AS start_address_county,
  sa.display_name AS start_address_display,
  ea.name AS end_address_name,
  ea.road AS end_address_road,
  ea.city AS end_address_city,
  ea.county AS end_address_county,
  ea.display_name AS end_address_display,
  (
    d.start_address_id IS NOT DISTINCT FROM src.start_address_id
    AND d.end_address_id IS NOT DISTINCT FROM src.end_address_id
  ) AS same_route
FROM drives d
CROSS JOIN src
LEFT JOIN addresses sa ON sa.id = d.start_address_id
LEFT JOIN addresses ea ON ea.id = d.end_address_id
WHERE d.car_id = $1
  AND d.id <> src.id
  AND (
    (src.start_address_id IS NOT NULL AND d.start_address_id = src.start_address_id)
    OR (src.end_address_id IS NOT NULL AND d.end_address_id = src.end_address_id)
  )
ORDER BY same_route DESC, d.start_date DESC, d.id DESC
LIMIT $3;
