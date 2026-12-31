-- 基线迁移：创建 Tesla Insight 自建的 app schema。
-- TeslaMate 的 public / private schema 一律只读，本项目所有衍生数据只写入 app schema。
CREATE SCHEMA IF NOT EXISTS "app";
