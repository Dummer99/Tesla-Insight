-- 阶段三（P2）app schema 表：远程命令审计、告警规则/记录、保养记录
CREATE TABLE "app"."command_logs" (
  "id" SERIAL NOT NULL,
  "request_id" VARCHAR(64) NOT NULL,
  "car_id" INTEGER NOT NULL,
  "command" VARCHAR(32) NOT NULL,
  "params" JSONB,
  "result" VARCHAR(16) NOT NULL,
  "error_code" VARCHAR(64),
  "duration_ms" INTEGER,
  "actor" VARCHAR(64) NOT NULL DEFAULT 'local',
  "source_ip" VARCHAR(64),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "command_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "command_logs_car_id_created_at_idx" ON "app"."command_logs"("car_id", "created_at");

CREATE TABLE "app"."alert_rules" (
  "code" VARCHAR(48) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "threshold" JSONB,
  "channels" JSONB,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "alert_rules_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "app"."alerts" (
  "id" SERIAL NOT NULL,
  "rule_code" VARCHAR(48) NOT NULL,
  "car_id" INTEGER NOT NULL,
  "severity" VARCHAR(16) NOT NULL DEFAULT 'warn',
  "message" VARCHAR(255) NOT NULL,
  "payload" JSONB,
  "triggered_at" TIMESTAMPTZ(6) NOT NULL,
  "acknowledged_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "alerts_car_id_triggered_at_idx" ON "app"."alerts"("car_id", "triggered_at");
CREATE INDEX "alerts_car_id_rule_code_triggered_at_idx" ON "app"."alerts"("car_id", "rule_code", "triggered_at");

CREATE TABLE "app"."maintenance_records" (
  "id" SERIAL NOT NULL,
  "car_id" INTEGER NOT NULL,
  "type" VARCHAR(32) NOT NULL,
  "title" VARCHAR(128) NOT NULL,
  "odometer_km" DECIMAL(10, 1),
  "performed_at" TIMESTAMPTZ(6),
  "due_at" TIMESTAMPTZ(6),
  "due_odometer_km" DECIMAL(10, 1),
  "cost_yuan" DECIMAL(10, 2),
  "note" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "maintenance_records_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "maintenance_records_car_id_idx" ON "app"."maintenance_records"("car_id");
