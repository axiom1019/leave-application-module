-- AlterTable
ALTER TABLE "attendance_days" ADD COLUMN     "corrected_fields" TEXT[] DEFAULT ARRAY[]::TEXT[];

