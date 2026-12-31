-- @scope carId,from,to
-- 行程列表（只读）。时间列 UTC 墙上时间，输出转换为带时区的 timestamptz。
-- 参数：$1 car_id, $2 from(UTC timestamp), $3 to(UTC timestamp, 半开区间),
--       $4 limit, $5 offset, $6 排序字段(null|distance|durationMin|speedMax), $7 排序方向(asc|desc),
--       $8 max_distance_km(可空：仅保留里程小于该值的短途),
--       $9 标签筛选命中的 drive_id 数组（可空：不按标签过滤；空数组：无匹配）,
--       $10 关键词 LIKE 模式（可空：起终点地址/描述/ID 模糊匹配）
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
  ea.display_name AS end_address_display
FROM drives d
LEFT JOIN addresses sa ON sa.id = d.start_address_id
LEFT JOIN addresses ea ON ea.id = d.end_address_id
WHERE d.car_id = $1
  AND d.start_date >= $2
  AND d.start_date < $3
  AND ($8::float8 IS NULL OR d.distance < $8::float8)
  AND ($9::int[] IS NULL OR d.id = ANY($9::int[]))
  AND (
    $10::text IS NULL
    OR CONCAT_WS(
      ' ',
      sa.name, sa.road, sa.city, sa.county, sa.display_name,
      ea.name, ea.road, ea.city, ea.county, ea.display_name,
      d.id::text
    ) ILIKE $10::text ESCAPE '\'
  )
ORDER BY
  CASE WHEN $6 = 'distance' AND $7 = 'asc' THEN d.distance END ASC NULLS LAST,
  CASE WHEN $6 = 'distance' AND $7 = 'desc' THEN d.distance END DESC NULLS LAST,
  CASE WHEN $6 = 'durationMin' AND $7 = 'asc' THEN d.duration_min END ASC NULLS LAST,
  CASE WHEN $6 = 'durationMin' AND $7 = 'desc' THEN d.duration_min END DESC NULLS LAST,
  CASE WHEN $6 = 'speedMax' AND $7 = 'asc' THEN d.speed_max END ASC NULLS LAST,
  CASE WHEN $6 = 'speedMax' AND $7 = 'desc' THEN d.speed_max END DESC NULLS LAST,
  d.start_date DESC,
  d.id DESC
LIMIT $4 OFFSET $5;
