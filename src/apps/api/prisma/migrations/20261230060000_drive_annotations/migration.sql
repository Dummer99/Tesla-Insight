-- 行程增强：app 自有行程标注（标签 + 备注），drive_id 为逻辑关联，不建外键
CREATE TABLE "app"."drive_annotations" (
  "drive_id" INTEGER NOT NULL,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "note" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "drive_annotations_pkey" PRIMARY KEY ("drive_id")
);
