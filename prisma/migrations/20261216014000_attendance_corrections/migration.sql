-- AlterTable
ALTER TABLE "attendance_days" ADD COLUMN     "corrected_at" TIMESTAMPTZ(6),
ADD COLUMN     "corrected_by_id" UUID,
ADD COLUMN     "correction_reason" VARCHAR(200) NOT NULL DEFAULT '',
ALTER COLUMN "upload_id" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_corrected_by_id_fkey" FOREIGN KEY ("corrected_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

