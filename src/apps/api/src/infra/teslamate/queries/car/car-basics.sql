-- @scope carId
-- 单车容量配置（行程耗电指标 energy.trip_kwh 需要 usable_kwh_new）
SELECT
  c.id,
  cs.usable_kwh_new
FROM cars c
LEFT JOIN car_settings cs ON cs.id = c.settings_id
WHERE c.id = $1;
