-- @scope carId
-- TeslaMate 中文版扩展元信息（版本展示用）
SELECT
  project_version,
  sql_revision
FROM teslamate_cn_extension_meta
ORDER BY id DESC
LIMIT 1;
