-- @scope carId,from,to
-- 数据质量：充电过程闭环情况与明细一致性（charges 经 charging_processes 归类，时间窗按充电开始时间）
SELECT
  (SELECT COUNT(*)::int FROM charging_processes cp WHERE cp.car_id = $1 AND cp.start_date >= $2 AND cp.start_date < $3 AND cp.end_date IS NULL) AS ongoing_processes,
  (SELECT COUNT(*)::int FROM charging_processes cp WHERE cp.car_id = $1 AND cp.start_date >= $2 AND cp.start_date < $3) AS total_processes,
  (SELECT COUNT(*)::int FROM charges c JOIN charging_processes cp ON cp.id = c.charging_process_id WHERE cp.car_id = $1 AND cp.start_date >= $2 AND cp.start_date < $3) AS total_charges;
