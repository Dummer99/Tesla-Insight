-- @scope carId,from,to
-- 充电习惯统计：直流/交流次数（依据 charges.fast_charger_present）、平均时长、满充/低电量次数、平均车外温度
-- 参数：$1 car_id, $2 from, $3 to
SELECT
  COUNT(*)::int AS total_charges,
  COUNT(*) FILTER (WHERE cp.end_date IS NOT NULL)::int AS completed_charges,
  COUNT(*) FILTER (WHERE cp.end_date IS NULL)::int AS ongoing_charges,
  COUNT(*) FILTER (
    WHERE cp.end_date IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM charges c
        WHERE c.charging_process_id = cp.id AND c.fast_charger_present
      )
  )::int AS dc_count,
  COUNT(*) FILTER (
    WHERE cp.end_date IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM charges c
        WHERE c.charging_process_id = cp.id AND c.fast_charger_present
      )
  )::int AS ac_count,
  ROUND(AVG(cp.duration_min) FILTER (WHERE cp.end_date IS NOT NULL))::int AS avg_duration_min,
  COUNT(*) FILTER (WHERE cp.end_battery_level >= 95)::int AS full_charge_count,
  COUNT(*) FILTER (WHERE cp.start_battery_level < 20)::int AS low_soc_count,
  ROUND(AVG(cp.outside_temp_avg)::numeric, 1)::float8 AS outside_temp_avg
FROM charging_processes cp
WHERE cp.car_id = $1
  AND cp.start_date >= $2
  AND cp.start_date < $3;
