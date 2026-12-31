-- @scope carId,chargingProcessId
-- 费用归属校验 + 各费用来源原始值（只读）：TeslaMate 原表 cost、TOU 结果表、TeslaMate 中文版公开覆盖表。
-- 参数：$1 car_id, $2 charging_process_id
SELECT
  cp.id,
  cp.car_id,
  cp.charge_energy_added,
  cp.cost AS base_cost,
  tc.cost_tou,
  pco.cost AS teslamate_override_cost,
  pco.rate AS teslamate_override_rate,
  cp.end_date AT TIME ZONE 'UTC' AS end_date_utc
FROM charging_processes cp
LEFT JOIN charging_processes_tou_cost tc ON tc.charging_process_id = cp.id
LEFT JOIN charging_process_cost_overrides pco ON pco.charging_process_id = cp.id
WHERE cp.id = $2
  AND cp.car_id = $1;
