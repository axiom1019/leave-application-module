-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "biometric_id" VARCHAR(20);

-- CreateTable
CREATE TABLE "biometric_uploads" (
    "id" UUID NOT NULL,
    "file_name" VARCHAR(200) NOT NULL,
    "date_from" DATE NOT NULL,
    "date_to" DATE NOT NULL,
    "people" INTEGER NOT NULL,
    "days" INTEGER NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "biometric_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_days" (
    "employee_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "am_in" VARCHAR(5),
    "am_out" VARCHAR(5),
    "pm_in" VARCHAR(5),
    "pm_out" VARCHAR(5),
    "upload_id" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "attendance_days_pkey" PRIMARY KEY ("employee_id","date")
);

-- CreateIndex
CREATE INDEX "biometric_uploads_uploaded_at_idx" ON "biometric_uploads"("uploaded_at");

-- CreateIndex
CREATE INDEX "attendance_days_date_idx" ON "attendance_days"("date");

-- CreateIndex
CREATE INDEX "attendance_days_upload_id_idx" ON "attendance_days"("upload_id");

-- CreateIndex
CREATE UNIQUE INDEX "employees_biometric_id_key" ON "employees"("biometric_id");

-- AddForeignKey
ALTER TABLE "biometric_uploads" ADD CONSTRAINT "biometric_uploads_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_upload_id_fkey" FOREIGN KEY ("upload_id") REFERENCES "biometric_uploads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

