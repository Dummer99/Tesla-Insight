-- @scope carId,driveId,from,to
-- 行程位置采样（只读）。定位点超过单次返回上限时按等步长抽稀（保留首尾）。
-- 以“列式聚合”返回单行（每列一个数组）：避免远程链路下大量小数据行的逐行传输开销，
-- 服务层再按 LTTB（曲线）/ 距离-时间阈值（轨迹）做二级降采样并做功率积分。
-- 参数：$1 car_id, $2 drive_id, $3 from, $4 to, $5 max_rows(≤ 5000)
WITH numbered AS (
  SELECT
    p.id,
    p.date,
    p.latitude,
    p.longitude,
    p.speed,
    p.power,
    p.battery_level,
    p.usable_battery_level,
    p.elevation,
    p.is_climate_on,
    p.battery_heater_on,
    ROW_NUMBER() OVER (ORDER BY p.date, p.id) AS rn,
    COUNT(*) OVER () AS total_rows
  FROM positions p
  WHERE p.car_id = $1
    AND p.drive_id = $2
    AND p.date >= $3
    AND p.date < $4
),
picked AS (
  SELECT
    rn,
    total_rows,
    date,
    latitude,
    longitude,
    speed,
    power,
    battery_level,
    usable_battery_level,
    elevation,
    is_climate_on,
    battery_heater_on
  FROM numbered
  WHERE total_rows <= $5::int
     OR rn = 1
     OR rn = total_rows
     OR (rn - 1) % CEIL(total_rows::numeric / $5::int) = 0
)
SELECT
  COALESCE(MAX(total_rows), 0)::int AS total_rows,
  COUNT(*)::int AS picked_rows,
  ARRAY_AGG((EXTRACT(EPOCH FROM date))::float8 ORDER BY rn) AS t_sec,
  ARRAY_AGG(latitude::float8 ORDER BY rn) AS latitude,
  ARRAY_AGG(longitude::float8 ORDER BY rn) AS longitude,
  ARRAY_AGG(speed ORDER BY rn) AS speed,
  ARRAY_AGG(power ORDER BY rn) AS power,
  ARRAY_AGG(battery_level ORDER BY rn) AS battery_level,
  ARRAY_AGG(usable_battery_level ORDER BY rn) AS usable_battery_level,
  ARRAY_AGG(elevation ORDER BY rn) AS elevation,
  ARRAY_AGG(is_climate_on ORDER BY rn) AS is_climate_on,
  ARRAY_AGG(battery_heater_on ORDER BY rn) AS battery_heater_on
FROM picked;
