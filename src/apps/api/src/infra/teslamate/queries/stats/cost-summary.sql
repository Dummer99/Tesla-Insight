-- @scope carId,from,to
-- 报告成本输入：窗口内充电过程的各费用来源原始值（app 手工覆盖在服务层按 chargingProcessIds 合并）
SELECT
  cp.id,
  cp.charge_energy_added,
  cp.cost AS base_cost,
  tc.cost_tou,
  pco.cost AS teslamate_override_cost
FROM charging_processes cp
LEFT JOIN charging_processes_tou_cost tc ON tc.charging_process_id = cp.id
LEFT JOIN charging_process_cost_overrides pco ON pco.charging_process_id = cp.id
WHERE cp.car_id = $1
  AND cp.start_date >= $2
  AND cp.start_date < $3
ORDER BY cp.start_date ASC, cp.id ASC;
