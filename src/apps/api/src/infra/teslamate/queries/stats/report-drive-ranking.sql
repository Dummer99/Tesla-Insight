-- @scope carId,from,to
-- 报告榜单：窗口内最佳（能耗最低）与最差（能耗最高）行程，各 1 条；仅统计距离 ≥ 0.1 km 的行程。
-- 单行程净耗电 = 原始 positions.power 梯形积分（放电为正），能耗 = 净耗电 × 1000 / 距离（Wh/km）。
WITH ordered AS (
  SELECT
    p.drive_id,
    p.date,
    p.power,
    LAG(p.date) OVER (PARTITION BY p.drive_id ORDER BY p.date, p.id) AS prev_date,
    LAG(p.power) OVER (PARTITION BY p.drive_id ORDER BY p.date, p.id) AS prev_power
  FROM positions p
  WHERE p.car_id = $1
    AND p.date >= $2
    AND p.date < $3
    AND p.drive_id IS NOT NULL
),
per_drive AS (
  SELECT
    drive_id,
    COALESCE(
      SUM(
        ((COALESCE(power, prev_power, 0) + COALESCE(prev_power, power, 0)) / 2.0)
          * EXTRACT(EPOCH FROM (date - prev_date)) / 3600.0
      ) FILTER (
        WHERE prev_date IS NOT NULL
          AND EXTRACT(EPOCH FROM (date - prev_date)) > 0
          AND EXTRACT(EPOCH FROM (date - prev_date)) <= 60
      ),
      0
    ) AS net_kwh
  FROM ordered
  GROUP BY drive_id
),
ranked AS (
  SELECT
    d.id AS drive_id,
    d.start_date AT TIME ZONE 'UTC' AS start_date_utc,
    d.distance,
    d.duration_min,
    ROUND((pd.net_kwh * 1000 / d.distance)::numeric, 1)::float8 AS consumption_wh_km,
    sa.name AS start_address_name,
    sa.road AS start_address_road,
    sa.county AS start_address_county,
    sa.city AS start_address_city,
    sa.display_name AS start_address_display,
    ea.name AS end_address_name,
    ea.road AS end_address_road,
    ea.county AS end_address_county,
    ea.city AS end_address_city,
    ea.display_name AS end_address_display
  FROM per_drive pd
  JOIN drives d ON d.id = pd.drive_id AND d.car_id = $1
  LEFT JOIN addresses sa ON sa.id = d.start_address_id
  LEFT JOIN addresses ea ON ea.id = d.end_address_id
  WHERE d.distance >= 0.1
    AND d.start_date >= $2
    AND d.start_date < $3
)
(SELECT
  'best' AS role,
  drive_id, start_date_utc, distance, duration_min, consumption_wh_km,
  start_address_name, start_address_road, start_address_county, start_address_city, start_address_display,
  end_address_name, end_address_road, end_address_county, end_address_city, end_address_display
FROM ranked
ORDER BY consumption_wh_km ASC, distance DESC
LIMIT 1)
UNION ALL
(SELECT
  'worst' AS role,
  drive_id, start_date_utc, distance, duration_min, consumption_wh_km,
  start_address_name, start_address_road, start_address_county, start_address_city, start_address_display,
  end_address_name, end_address_road, end_address_county, end_address_city, end_address_display
FROM ranked
ORDER BY consumption_wh_km DESC, distance DESC
LIMIT 1);
