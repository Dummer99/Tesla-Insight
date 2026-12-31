-- @scope carId,chargingProcessIds
-- 应用 TOU 计算用小时电量桶（只读聚合，ADR-0006/0008）：以每个充电过程首个非空 charge_energy_added 为基线做累计差分，
-- 按 Asia/Shanghai 本地小时与星期（weekday_bit: 0=周一..6=周日）聚合充入电量；附过程权威总电量用于归一化。
-- 参数：$1 car_id, $2 charging_process_id 数组, $3 行数上限
WITH samples AS (
  SELECT
    c.charging_process_id,
    c.date,
    c.id AS sample_id,
    (c.date + interval '8 hours') AS sh_date,
    c.charge_energy_added,
    cp.charge_energy_added AS process_energy_added,
    COALESCE(c.fast_charger_present, false) AS is_dc
  FROM charges c
  JOIN charging_processes cp ON cp.id = c.charging_process_id
  WHERE cp.car_id = $1
    AND c.charging_process_id = ANY($2::int[])
    AND c.charge_energy_added IS NOT NULL
),
deltas AS (
  SELECT
    charging_process_id,
    sh_date,
    process_energy_added,
    is_dc,
    GREATEST(
      charge_energy_added
        - COALESCE(
          LAG(charge_energy_added) OVER (
            PARTITION BY charging_process_id ORDER BY date, sample_id
          ),
          FIRST_VALUE(charge_energy_added) OVER (
            PARTITION BY charging_process_id ORDER BY date, sample_id
          )
        ),
      0
    ) AS delta
  FROM samples
)
SELECT
  charging_process_id,
  (EXTRACT(ISODOW FROM sh_date)::int - 1) AS weekday_bit,
  EXTRACT(HOUR FROM sh_date)::int AS hour,
  SUM(delta)::float8 AS energy_kwh,
  MAX(process_energy_added)::float8 AS process_energy_added,
  BOOL_OR(is_dc) AS is_dc
FROM deltas
WHERE delta > 0
GROUP BY charging_process_id, EXTRACT(ISODOW FROM sh_date), EXTRACT(HOUR FROM sh_date)
ORDER BY charging_process_id ASC, weekday_bit ASC, hour ASC
LIMIT $3;
