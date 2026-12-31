-- @scope carId,from,to
-- 车辆状态区间汇总：与 [from, to) 有重叠的状态按裁剪后的时长累加（$3 传入 min(now, windowEnd)）
SELECT
  COALESCE(
    SUM(EXTRACT(EPOCH FROM (LEAST(COALESCE(s.end_date, $3), $3) - GREATEST(s.start_date, $2))))
      FILTER (WHERE s.state = 'online'),
    0
  )::float8 AS online_sec,
  COALESCE(
    SUM(EXTRACT(EPOCH FROM (LEAST(COALESCE(s.end_date, $3), $3) - GREATEST(s.start_date, $2))))
      FILTER (WHERE s.state = 'offline'),
    0
  )::float8 AS offline_sec,
  COALESCE(
    SUM(EXTRACT(EPOCH FROM (LEAST(COALESCE(s.end_date, $3), $3) - GREATEST(s.start_date, $2))))
      FILTER (WHERE s.state = 'asleep'),
    0
  )::float8 AS asleep_sec
FROM states s
WHERE s.car_id = $1
  AND s.start_date < $3
  AND (s.end_date IS NULL OR s.end_date > $2);
