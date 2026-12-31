-- @scope carId,from,to
-- 时间窗内充电汇总（进行中记录单独计数）
SELECT
  COUNT(*)::int AS charge_count,
  COUNT(*) FILTER (WHERE cp.end_date IS NOT NULL)::int AS completed_count,
  COUNT(*) FILTER (WHERE cp.end_date IS NULL)::int AS ongoing_count,
  COALESCE(SUM(cp.charge_energy_added), 0)::float8 AS energy_added_kwh,
  COUNT(*) FILTER (
    WHERE EXISTS (
      SELECT 1 FROM charges c
      WHERE c.charging_process_id = cp.id AND c.fast_charger_present
    )
  )::int AS dc_count
FROM charging_processes cp
WHERE cp.car_id = $1
  AND cp.start_date >= $2
  AND cp.start_date < $3;
