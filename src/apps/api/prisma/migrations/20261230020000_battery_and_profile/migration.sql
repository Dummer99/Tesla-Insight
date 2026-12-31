-- 电池健康快照表（app schema 自有衍生数据；car_id / charging_process_id 为逻辑关联，不加外键）
CREATE TABLE "app"."battery_snapshots" (
  "id" SERIAL NOT NULL,
  "car_id" INTEGER NOT NULL,
  "captured_at" TIMESTAMPTZ(6) NOT NULL,
  "soc" SMALLINT,
  "rated_range_km" DECIMAL(6, 2),
  "capacity_est" DECIMAL(6, 2),
  "charging_process_id" INTEGER,
  "source" VARCHAR(32) NOT NULL DEFAULT 'charge_end',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "battery_snapshots_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "battery_snapshots_car_id_charging_process_id_key"
  ON "app"."battery_snapshots"("car_id", "charging_process_id");
CREATE INDEX "battery_snapshots_car_id_captured_at_idx"
  ON "app"."battery_snapshots"("car_id", "captured_at");

-- 车辆标称参数（标称额定续航 / 新车可用容量）：TeslaMate car_settings 只读，缺失值在 app 侧可配置
CREATE TABLE "app"."car_profiles" (
  "car_id" INTEGER NOT NULL,
  "nominal_rated_range_km" DECIMAL(6, 2),
  "usable_kwh_new" DECIMAL(5, 2),
  "note" VARCHAR(255),
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "car_profiles_pkey" PRIMARY KEY ("car_id")
);
