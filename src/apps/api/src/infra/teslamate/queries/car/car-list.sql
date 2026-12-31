-- @scope carId
-- 车辆主数据 + 关联计数（只读）。车辆数量极少，逐车标量子查询成本可忽略。
SELECT
  c.id,
  c.name,
  c.model,
  c.marketing_name,
  c.trim_badging,
  c.vin,
  c.display_priority,
  cs.usable_kwh_new,
  (SELECT COUNT(*)::int FROM drives d WHERE d.car_id = c.id) AS drive_count,
  (SELECT COUNT(*)::int FROM charging_processes cp WHERE cp.car_id = c.id) AS charge_count
FROM cars c
LEFT JOIN car_settings cs ON cs.id = c.settings_id
ORDER BY c.display_priority ASC, c.id ASC;
