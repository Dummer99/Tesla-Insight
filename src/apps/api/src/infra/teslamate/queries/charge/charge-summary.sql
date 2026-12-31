-- @scope carId,from,to
-- 充电列表汇总：总数、充入电量、进行中数量、直流次数；$4 关键词 LIKE 模式与列表筛选条件保持一致
SELECT
  COUNT(*)::int AS total,
  COALESCE(SUM(cp.charge_energy_added), 0)::float8 AS total_energy_added_kwh,
  COUNT(*) FILTER (WHERE cp.end_date IS NULL)::int AS ongoing_count,
  COUNT(*) FILTER (
    WHERE EXISTS (
      SELECT 1 FROM charges c
      WHERE c.charging_process_id = cp.id AND c.fast_charger_present
    )
  )::int AS dc_count
FROM charging_processes cp
LEFT JOIN addresses a ON a.id = cp.address_id
WHERE cp.car_id = $1
  AND cp.start_date >= $2
  AND cp.start_date < $3
  AND (
    $4::text IS NULL
    OR CONCAT_WS(
      ' ',
      a.name, a.road, a.city, a.county, a.display_name, cp.id::text
    ) ILIKE $4::text ESCAPE '\'
  );
