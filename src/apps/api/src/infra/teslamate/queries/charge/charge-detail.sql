-- @scope carId,chargingProcessId
-- 单次充电过程详情（只读）；$1 car_id, $2 charging_process_id
SELECT
  cp.id,
  cp.car_id,
  cp.start_date AT TIME ZONE 'UTC' AS start_date_utc,
  cp.end_date AT TIME ZONE 'UTC' AS end_date_utc,
  cp.charge_energy_added,
  cp.charge_energy_used,
  cp.duration_min,
  cp.start_battery_level,
  cp.end_battery_level,
  cp.start_rated_range_km,
  cp.end_rated_range_km,
  cp.outside_temp_avg,
  cp.cost,
  cp.geofence_id,
  a.name AS address_name,
  a.road AS address_road,
  a.city AS address_city,
  a.county AS address_county,
  a.display_name AS address_display
FROM charging_processes cp
LEFT JOIN addresses a ON a.id = cp.address_id
WHERE cp.car_id = $1
  AND cp.id = $2;
