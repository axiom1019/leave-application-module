-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "removed_at" TIMESTAMPTZ(6),
ADD COLUMN     "removed_by" UUID;
