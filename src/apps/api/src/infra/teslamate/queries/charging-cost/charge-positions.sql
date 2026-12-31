-- @scope carId,chargingProcessIds
-- 充电起始位置（只读，用于匹配应用电价围栏）：charging_processes.position_id -> positions。
-- 参数：$1 car_id, $2 charging_process_id 数组
SELECT
  cp.id AS charging_process_id,
  p.latitude::float8 AS latitude,
  p.longitude::float8 AS longitude
FROM charging_processes cp
LEFT JOIN positions p ON p.id = cp.position_id
WHERE cp.car_id = $1
  AND cp.id = ANY($2::int[]);
