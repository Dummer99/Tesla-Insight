-- @scope carId
-- 电价配置状态：围栏数、分时电价规则数、默认电价（只读）
SELECT
  (SELECT COUNT(*)::int FROM geofences) AS geofence_count,
  (SELECT COUNT(*)::int FROM tou_rates) AS tou_rate_count,
  (SELECT default_rate FROM tou_settings LIMIT 1) AS default_rate;
