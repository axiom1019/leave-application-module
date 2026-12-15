-- AlterTable
ALTER TABLE "coc_entries" ADD COLUMN     "note" VARCHAR(200) NOT NULL DEFAULT '',
ADD COLUMN     "overtime_hours" DECIMAL(6,1),
ADD COLUMN     "rate" DECIMAL(3,1);
