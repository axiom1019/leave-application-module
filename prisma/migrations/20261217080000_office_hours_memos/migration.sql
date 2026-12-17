-- CreateTable
CREATE TABLE "office_hours_memos" (
    "id" UUID NOT NULL,
    "date_from" DATE NOT NULL,
    "date_to" DATE NOT NULL,
    "memo" VARCHAR(120) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "office_hours_memos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "office_hours_memos_date_from_idx" ON "office_hours_memos"("date_from");
