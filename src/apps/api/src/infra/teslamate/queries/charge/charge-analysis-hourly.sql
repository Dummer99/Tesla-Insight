-- @scope carId,from,to
-- 充电时段分布（只读）：按充电开始时刻的 Asia/Shanghai 本地小时（UTC+8）聚合次数与电量。
-- 参数：$1 car_id, $2 from(UTC timestamp), $3 to(UTC timestamp, 半开区间)
SELECT
  EXTRACT(HOUR FROM (cp.start_date + interval '8 hours'))::int AS hour,
  COUNT(*)::int AS charge_count,
  COALESCE(SUM(cp.charge_energy_added), 0)::float8 AS energy_kwh
FROM charging_processes cp
WHERE cp.car_id = $1
  AND cp.start_date >= $2
  AND cp.start_date < $3
GROUP BY EXTRACT(HOUR FROM (cp.start_date + interval '8 hours'))
ORDER BY hour ASC;
