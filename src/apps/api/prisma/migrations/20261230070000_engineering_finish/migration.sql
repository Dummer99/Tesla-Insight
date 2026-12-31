-- 工程收尾（ADR-0015）：物化快照表、行程轨迹预计算、同步任务状态
CREATE TABLE "app"."mv_daily_stats" (
  "car_id" INTEGER NOT NULL,
  "day" VARCHAR(10) NOT NULL,
  "trips" INTEGER NOT NULL DEFAULT 0,
  "distance_km" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "drive_minutes" INTEGER NOT NULL DEFAULT 0,
  "charge_count" INTEGER NOT NULL DEFAULT 0,
  "charge_energy_kwh" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "dc_count" INTEGER NOT NULL DEFAULT 0,
  "refreshed_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "mv_daily_stats_pkey" PRIMARY KEY ("car_id", "day")
);

CREATE TABLE "app"."mv_hourly_stats" (
  "car_id" INTEGER NOT NULL,
  "day" VARCHAR(10) NOT NULL,
  "hour" SMALLINT NOT NULL,
  "trip_count" INTEGER NOT NULL DEFAULT 0,
  "distance_km" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "charge_count" INTEGER NOT NULL DEFAULT 0,
  "charge_energy_kwh" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "refreshed_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "mv_hourly_stats_pkey" PRIMARY KEY ("car_id", "day", "hour")
);

CREATE TABLE "app"."drive_tracks" (
  "drive_id" INTEGER NOT NULL,
  "car_id" INTEGER NOT NULL,
  "signature" VARCHAR(160) NOT NULL,
  "payload" JSONB NOT NULL,
  "computed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "drive_tracks_pkey" PRIMARY KEY ("drive_id")
);
CREATE INDEX "drive_tracks_car_id_idx" ON "app"."drive_tracks"("car_id");

CREATE TABLE "app"."sync_state" (
  "key" VARCHAR(96) NOT NULL,
  "task" VARCHAR(48) NOT NULL,
  "car_id" INTEGER,
  "status" VARCHAR(16) NOT NULL,
  "message" VARCHAR(255),
  "duration_ms" INTEGER,
  "cursor" VARCHAR(128),
  "last_success_at" TIMESTAMPTZ(6),
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "sync_state_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "sync_state_car_id_task_idx" ON "app"."sync_state"("car_id", "task");
