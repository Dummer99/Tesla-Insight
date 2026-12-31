-- @scope carId,chargingProcessId
-- 充电采样明细（只读，供功率曲线）。charges 经 charging_processes 归属校验（服务层保证 carId 匹配）。
-- 参数：$1 charging_process_id, $2 limit(≤ 5000)
SELECT
  date AT TIME ZONE 'UTC' AS date_utc,
  charger_power,
  charger_voltage,
  charger_actual_current,
  charger_phases,
  battery_level,
  charge_energy_added,
  outside_temp,
  battery_heater_on,
  fast_charger_present
FROM charges
WHERE charging_process_id = $1
ORDER BY date ASC, id ASC
LIMIT $2;
