-- @scope carId,from,to
-- 充电分析汇总（只读）：按充电过程判定直流/交流（fast_charger_present 任一为真即直流），统计次数/电量/时长。
-- 参数：$1 car_id, $2 from(UTC timestamp), $3 to(UTC timestamp, 半开区间)
WITH per_process AS (
  SELECT
    cp.id,
    cp.charge_energy_added,
    cp.duration_min,
    BOOL_OR(COALESCE(c.fast_charger_present, false)) AS is_dc,
    COUNT(c.id)::int AS sample_count
  FROM charging_processes cp
  LEFT JOIN charges c ON c.charging_process_id = cp.id
  WHERE cp.car_id = $1
    AND cp.start_date >= $2
    AND cp.start_date < $3
  GROUP BY cp.id
)
SELECT
  COUNT(*)::int AS charge_count,
  COUNT(*) FILTER (WHERE sample_count > 0 AND is_dc)::int AS dc_count,
  COUNT(*) FILTER (WHERE sample_count > 0 AND NOT is_dc)::int AS ac_count,
  COUNT(*) FILTER (WHERE sample_count = 0)::int AS unknown_count,
  COALESCE(SUM(charge_energy_added), 0)::float8 AS total_energy_kwh,
  COALESCE(SUM(charge_energy_added) FILTER (WHERE sample_count > 0 AND is_dc), 0)::float8
    AS dc_energy_kwh,
  COALESCE(SUM(charge_energy_added) FILTER (WHERE sample_count > 0 AND NOT is_dc), 0)::float8
    AS ac_energy_kwh,
  COALESCE(SUM(duration_min), 0)::int AS total_duration_min
FROM per_process;
