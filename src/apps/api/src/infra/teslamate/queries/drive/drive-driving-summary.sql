-- @scope carId,driveId,from,to
-- 驾驶行为聚合（基于原始 positions，与 metric.driving.detectDrivingEvents 同口径，ADR-0006 / ADR-0016）：
-- 1) 速度先做 3 点中值平滑（相邻点间隔 > $5 秒不参与平滑），抑制 GPS 单点速度跳变；
-- 2) 间隔 > $5 秒的区间剔除并打断事件连续性；
-- 3) 平滑后加速度连续 $9(2) 个采样同向超阈值才确认为一次急加速/急刹事件。
-- 参数：$1 car_id, $2 drive_id, $3 from, $4 to,
--       $5 max_gap_s(10), $6 accel_threshold_mps2(0.3g), $7 brake_threshold_mps2(0.35g), $8 overspeed_kmh(120),
--       $9 confirm_samples(2)
WITH ordered AS (
  SELECT
    p.id,
    p.date,
    p.speed,
    LAG(p.date) OVER w AS prev_date,
    LAG(p.speed) OVER w AS prev_speed,
    LEAD(p.date) OVER w AS next_date,
    LEAD(p.speed) OVER w AS next_speed
  FROM positions p
  WHERE p.car_id = $1
    AND p.drive_id = $2
    AND p.date >= $3
    AND p.date < $4
  WINDOW w AS (ORDER BY p.date, p.id)
),
smoothed AS (
  SELECT
    o.id,
    o.date,
    o.speed,
    o.prev_date,
    o.prev_speed,
    o.next_date,
    o.next_speed,
    CASE
      WHEN o.speed IS NULL THEN NULL
      ELSE (
        SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY v)
        FROM unnest(
          ARRAY[
            o.speed,
            CASE
              WHEN o.prev_date IS NOT NULL
                AND o.prev_speed IS NOT NULL
                AND EXTRACT(EPOCH FROM (o.date - o.prev_date)) <= $5::float8
              THEN o.prev_speed
            END,
            CASE
              WHEN o.next_date IS NOT NULL
                AND o.next_speed IS NOT NULL
                AND EXTRACT(EPOCH FROM (o.next_date - o.date)) <= $5::float8
              THEN o.next_speed
            END
          ]
        ) AS v
        WHERE v IS NOT NULL
      )
    END AS smooth_speed
  FROM ordered o
),
calc AS (
  SELECT
    s.id,
    s.date,
    s.speed,
    s.prev_date,
    s.prev_speed,
    s.smooth_speed,
    LAG(s.smooth_speed) OVER (ORDER BY s.date, s.id) AS prev_smooth_speed,
    EXTRACT(EPOCH FROM (s.date - s.prev_date))::float8 AS dt
  FROM smoothed s
),
valid AS (
  SELECT
    c.id,
    c.date,
    c.speed,
    c.dt,
    ((c.smooth_speed - c.prev_smooth_speed) / 3.6) / NULLIF(c.dt, 0) AS accel_mps2
  FROM calc c
  WHERE c.prev_date IS NOT NULL
    AND c.speed IS NOT NULL
    AND c.prev_speed IS NOT NULL
    AND c.smooth_speed IS NOT NULL
    AND c.prev_smooth_speed IS NOT NULL
    AND c.dt > 0
    AND c.dt <= $5::float8
),
marked AS (
  SELECT
    v.id,
    v.date,
    v.speed,
    v.dt,
    CASE
      WHEN v.accel_mps2 > $6::float8 THEN 1
      WHEN v.accel_mps2 < -($7::float8) THEN -1
      ELSE 0
    END AS dir
  FROM valid v
),
flagged AS (
  SELECT
    m.id,
    m.date,
    m.speed,
    m.dt,
    m.dir,
    LAG(m.dir) OVER (ORDER BY m.date, m.id) AS prev_dir
  FROM marked m
),
runs AS (
  SELECT
    f.id,
    f.date,
    f.speed,
    f.dt,
    f.dir,
    f.prev_dir,
    SUM(
      CASE
        WHEN f.dir <> 0 AND (f.prev_dir IS NULL OR f.prev_dir <> f.dir) THEN 1
        ELSE 0
      END
    ) OVER (ORDER BY f.date, f.id) AS run_id
  FROM flagged f
),
run_totals AS (
  SELECT r.run_id, MAX(r.dir) AS dir, COUNT(*)::int AS len
  FROM runs r
  WHERE r.dir <> 0
  GROUP BY r.run_id
)
SELECT
  COALESCE(SUM(v.dt), 0)::float8 AS moving_sec,
  COALESCE(SUM(v.dt) FILTER (WHERE v.speed > $8::float8), 0)::float8 AS overspeed_sec,
  COALESCE(SUM(v.dt) FILTER (WHERE v.speed = 0), 0)::float8 AS idle_sec,
  COALESCE(
    (SELECT COUNT(*)::int FROM run_totals t WHERE t.len >= $9::int AND t.dir = 1),
    0
  ) AS hard_accel_count,
  COALESCE(
    (SELECT COUNT(*)::int FROM run_totals t WHERE t.len >= $9::int AND t.dir = -1),
    0
  ) AS hard_brake_count
FROM valid v;
