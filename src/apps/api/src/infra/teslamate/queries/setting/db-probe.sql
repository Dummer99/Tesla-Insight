-- @scope carId
-- 连接探活：返回 PostgreSQL 版本（只读探测，不访问业务表）
SELECT version() AS version;
