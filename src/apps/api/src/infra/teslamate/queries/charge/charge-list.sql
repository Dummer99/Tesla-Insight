-- @scope carId,from,to
-- 充电过程列表（只读）+ 地址 + 费用来源原始值 + 明细聚合（峰值功率 / 直流判定）。
-- 参数：$1 car_id, $2 from, $3 to, $4 limit, $5 offset, $6 关键词 LIKE 模式（可空）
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
  tc.cost_tou,
  pco.cost AS teslamate_override_cost,
  a.name AS address_name,
  a.road AS address_road,
  a.city AS address_city,
  a.county AS address_county,
  a.display_name AS address_display,
  MAX(c.charger_power) AS peak_power_kw,
  BOOL_OR(COALESCE(c.fast_charger_present, false)) AS is_dc,
  COUNT(c.id)::int AS sample_count
FROM charging_processes cp
LEFT JOIN addresses a ON a.id = cp.address_id
LEFT JOIN charging_processes_tou_cost tc ON tc.charging_process_id = cp.id
LEFT JOIN charging_process_cost_overrides pco ON pco.charging_process_id = cp.id
LEFT JOIN charges c ON c.charging_process_id = cp.id
WHERE cp.car_id = $1
  AND cp.start_date >= $2
  AND cp.start_date < $3
  AND (
    $6::text IS NULL
    OR CONCAT_WS(
      ' ',
      a.name, a.road, a.city, a.county, a.display_name, cp.id::text
    ) ILIKE $6::text ESCAPE '\'
  )
GROUP BY cp.id, a.id, tc.charging_process_id, pco.charging_process_id
ORDER BY cp.start_date DESC, cp.id DESC
LIMIT $4 OFFSET $5;
