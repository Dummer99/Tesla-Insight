-- @scope carId,driveId,from,to
-- 驾驶事件位置（急加速 / 急刹，3 点中值平滑 + 连续 $10(2) 个同向采样确认；ADR-0016），
-- 事件点取确认采样（同向运行第 2 个采样），供轨迹地图打点；最多返回 $9 条（按时间升序）
-- 参数：$1 car_id, $2 drive_id, $3 from, $4 to, $5 max_gap_s(10),
--       $6 accel_threshold_mps2, $7 brake_threshold_mps2, $8 drive_start_epoch_sec, $9 limit,
--       $10 confirm_samples(2)
WITH ordered AS (
  SELECT
    p.id,
    p.date,
    p.speed,
    p.latitude::float8 AS latitude,
    p.longitude::float8 AS longitude,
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
    o.latitude,
    o.longitude,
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
    s.latitude,
    s.longitude,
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
    c.latitude,
    c.longitude,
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
    v.latitude,
    v.longitude,
    v.accel_mps2,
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
    m.latitude,
    m.longitude,
    m.accel_mps2,
    m.dir,
    LAG(m.dir) OVER (ORDER BY m.date, m.id) AS prev_dir
  FROM marked m
),
runs AS (
  SELECT
    f.id,
    f.date,
    f.speed,
    f.latitude,
    f.longitude,
    f.accel_mps2,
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
numbered AS (
  SELECT
    r.id,
    r.date,
    r.speed,
    r.latitude,
    r.longitude,
    r.accel_mps2,
    r.dir,
    r.prev_dir,
    r.run_id,
    ROW_NUMBER() OVER (PARTITION BY r.run_id ORDER BY r.date, r.id) AS rn,
    COUNT(*) OVER (PARTITION BY r.run_id) AS run_len
  FROM runs r
  WHERE r.dir <> 0
)
SELECT
  CASE WHEN n.dir = 1 THEN 'accel' ELSE 'brake' END AS kind,
  (EXTRACT(EPOCH FROM n.date) - $8::float8)::float8 AS t_sec,
  n.latitude,
  n.longitude,
  n.speed AS speed_kmh,
  (n.accel_mps2 / 9.80665)::float8 AS accel_g
FROM numbered n
WHERE n.rn = 2
  AND n.run_len >= $10::int
ORDER BY n.date, n.id
LIMIT $9::int;
