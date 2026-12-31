-- 电价配置：应用自有地理围栏、分时电价规则与默认电价（app schema，不写 TeslaMate public 表）
CREATE TABLE "app"."charging_geofences" (
  "id" SERIAL NOT NULL,
  "name" VARCHAR(128) NOT NULL,
  "latitude" DECIMAL(8, 6) NOT NULL,
  "longitude" DECIMAL(9, 6) NOT NULL,
  "radius_m" INTEGER NOT NULL DEFAULT 200,
  "cost_per_unit" DECIMAL(9, 4),
  "session_fee" DECIMAL(14, 2),
  "billing_type" VARCHAR(16) NOT NULL DEFAULT 'per_kwh',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "charging_geofences_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "app"."tou_rates" (
  "id" SERIAL NOT NULL,
  "geofence_id" INTEGER,
  "hour_start" SMALLINT NOT NULL,
  "hour_end" SMALLINT NOT NULL,
  "rate" DECIMAL(10, 4) NOT NULL,
  "weekday_mask" SMALLINT NOT NULL DEFAULT 127,
  "apply_to_dc" BOOLEAN NOT NULL DEFAULT true,
  "label" VARCHAR(16),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "tou_rates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tou_rates_geofence_id_fkey" FOREIGN KEY ("geofence_id") REFERENCES "app"."charging_geofences"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "tou_rates_geofence_id_idx" ON "app"."tou_rates"("geofence_id");

CREATE TABLE "app"."charging_settings" (
  "id" BOOLEAN NOT NULL DEFAULT true,
  "default_rate" DECIMAL(10, 4),
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "charging_settings_pkey" PRIMARY KEY ("id")
);
