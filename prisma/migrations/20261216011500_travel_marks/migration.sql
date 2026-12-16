-- CreateEnum
CREATE TYPE "TravelKind" AS ENUM ('TRAVEL_ORDER', 'LOCATOR_SLIP');

-- CreateEnum
CREATE TYPE "DayPart" AS ENUM ('WHOLE_DAY', 'AM', 'PM');

-- CreateTable
CREATE TABLE "travel_marks" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "kind" "TravelKind" NOT NULL,
    "number" VARCHAR(60) NOT NULL,
    "date_from" DATE NOT NULL,
    "date_to" DATE NOT NULL,
    "part" "DayPart" NOT NULL DEFAULT 'WHOLE_DAY',
    "purpose" VARCHAR(200) NOT NULL DEFAULT '',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "travel_marks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "travel_marks_employee_id_date_from_idx" ON "travel_marks"("employee_id", "date_from");

-- AddForeignKey
ALTER TABLE "travel_marks" ADD CONSTRAINT "travel_marks_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "travel_marks" ADD CONSTRAINT "travel_marks_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

