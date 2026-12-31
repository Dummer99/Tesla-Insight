-- @scope carId,driveId
-- 单段行程详情（只读）；$1 car_id, $2 drive_id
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
  d.inside_temp_avg,
  d.start_rated_range_km,
  d.end_rated_range_km,
  d.start_ideal_range_km,
  d.end_ideal_range_km,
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
  AND d.id = $2;
