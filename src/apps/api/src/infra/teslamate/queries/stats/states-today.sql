-- @scope carId,from,to
-- 与时间窗 [from, to) 有重叠的车辆状态区间（进行中的状态 end_date 为 NULL）
SELECT
  s.state::text AS state,
  s.start_date AT TIME ZONE 'UTC' AS start_date_utc,
  s.end_date AT TIME ZONE 'UTC' AS end_date_utc
FROM states s
WHERE s.car_id = $1
  AND s.start_date < $3
  AND (s.end_date IS NULL OR s.end_date > $2)
ORDER BY s.start_date ASC, s.id ASC;
