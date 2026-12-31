-- @scope carId,from,to
-- 充电站统计（只读）：按充电地点地址聚合次数、电量与最近充电时间；station_total 为周期内去重地点总数。
-- 参数：$1 car_id, $2 from(UTC timestamp), $3 to(UTC timestamp, 半开区间), $4 limit(≤ 50)
SELECT
  cp.address_id,
  a.name AS address_name,
  a.road AS address_road,
  a.city AS address_city,
  a.county AS address_county,
  a.display_name AS address_display,
  COUNT(*)::int AS charge_count,
  COALESCE(SUM(cp.charge_energy_added), 0)::float8 AS energy_kwh,
  MAX(cp.start_date AT TIME ZONE 'UTC') AS last_charge_utc,
  COUNT(*) OVER ()::int AS station_total
FROM charging_processes cp
LEFT JOIN addresses a ON a.id = cp.address_id
WHERE cp.car_id = $1
  AND cp.start_date >= $2
  AND cp.start_date < $3
GROUP BY cp.address_id, a.id
ORDER BY charge_count DESC, energy_kwh DESC, cp.address_id ASC NULLS LAST
LIMIT $4;
