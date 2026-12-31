-- @scope carId,from,to
-- 告警评估上下文：最近位置/电量、最近行程、未闭环充电（时间窗 [from, to) 为回溯窗口，通常取近 365 天）
SELECT
  (SELECT MAX(p.date) AT TIME ZONE 'UTC' FROM positions p WHERE p.car_id = $1 AND p.date >= $2 AND p.date < $3) AS last_position_utc,
  (SELECT p.battery_level FROM positions p WHERE p.car_id = $1 AND p.date >= $2 AND p.date < $3 ORDER BY p.date DESC, p.id DESC LIMIT 1) AS latest_soc,
  (SELECT MAX(d.start_date) AT TIME ZONE 'UTC' FROM drives d WHERE d.car_id = $1 AND d.start_date >= $2 AND d.start_date < $3) AS last_drive_utc,
  (SELECT cp.start_date AT TIME ZONE 'UTC' FROM charging_processes cp WHERE cp.car_id = $1 AND cp.start_date >= $2 AND cp.start_date < $3 AND cp.end_date IS NULL ORDER BY cp.start_date ASC LIMIT 1) AS open_charge_start_utc;
