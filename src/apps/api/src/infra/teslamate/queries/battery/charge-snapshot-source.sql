-- @scope carId
-- 电池快照来源：已闭环的充电过程（用于回填 app.battery_snapshots 与容量估算样本）
SELECT
  cp.id,
  cp.car_id,
  cp.end_date AT TIME ZONE 'UTC' AS end_date_utc,
  cp.start_battery_level,
  cp.end_battery_level,
  cp.end_rated_range_km,
  cp.charge_energy_added,
  cp.charge_energy_used
FROM charging_processes cp
WHERE cp.car_id = $1
  AND cp.end_date IS NOT NULL
  AND cp.end_battery_level IS NOT NULL
ORDER BY cp.end_date ASC, cp.id ASC;
