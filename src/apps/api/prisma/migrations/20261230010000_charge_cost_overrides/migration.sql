-- 充电费用手工覆盖表（app schema 自有衍生数据）
-- 说明：TeslaMate 的 public.charging_process_cost_overrides 属于只读底座（禁止写入），
-- 本表由本项目维护，charging_process_id 与 public.charging_processes.id 为逻辑关联，不加外键。
CREATE TABLE "app"."charge_cost_overrides" (
  "charging_process_id" INTEGER NOT NULL,
  "total_cost" DECIMAL(10, 4) NOT NULL,
  "unit_price" DECIMAL(10, 4),
  "note" VARCHAR(255),
  "source" VARCHAR(32) NOT NULL DEFAULT 'manual',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "charge_cost_overrides_pkey" PRIMARY KEY ("charging_process_id")
);
