-- @scope carId,from,to
-- 数据质量：各表行数（按车辆/时间窗统计）+ 数据起止时间
SELECT
  (SELECT COUNT(*)::int FROM positions p WHERE p.car_id = $1 AND p.date >= $2 AND p.date < $3) AS positions,
  (SELECT COUNT(*)::int FROM drives d WHERE d.car_id = $1 AND d.start_date >= $2 AND d.start_date < $3) AS drives,
  (SELECT COUNT(*)::int FROM charging_processes cp WHERE cp.car_id = $1 AND cp.start_date >= $2 AND cp.start_date < $3) AS charging_processes,
  (SELECT COUNT(*)::int FROM charges c JOIN charging_processes cp ON cp.id = c.charging_process_id WHERE cp.car_id = $1 AND cp.start_date >= $2 AND cp.start_date < $3) AS charges,
  (SELECT COUNT(*)::int FROM states s WHERE s.car_id = $1 AND s.start_date >= $2 AND s.start_date < $3) AS states,
  (SELECT COUNT(*)::int FROM updates u WHERE u.car_id = $1) AS updates,
  (SELECT COUNT(*)::int FROM addresses) AS addresses,
  (SELECT COUNT(*)::int FROM geofences) AS geofences,
  (SELECT COUNT(*)::int FROM tou_rates) AS tou_rates,
  (SELECT COUNT(*)::int FROM import_runs) AS import_runs,
  (SELECT MIN(p.date) AT TIME ZONE 'UTC' FROM positions p WHERE p.car_id = $1 AND p.date >= $2 AND p.date < $3) AS first_date_utc,
  (SELECT MAX(p.date) AT TIME ZONE 'UTC' FROM positions p WHERE p.car_id = $1 AND p.date >= $2 AND p.date < $3) AS last_date_utc;
