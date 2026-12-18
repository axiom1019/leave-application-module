-- Split the HR role (Ace, 2026-12-18): leave officers per group of staff, a DTR officer, a schedule
-- officer and a view-only role. Whoever had HR loses it; the administrator ticks their new roles on People.
ALTER TYPE "Role" RENAME TO "Role_old";
CREATE TYPE "Role" AS ENUM ('DIVISION_CHIEF', 'SUPERVISING_AO', 'CAO', 'REGIONAL_DIRECTOR', 'LEAVE_REGULAR', 'LEAVE_COS', 'DTR', 'SCHEDULES', 'VIEWER', 'ADMIN');
ALTER TABLE "employees" ALTER COLUMN "roles" DROP DEFAULT;
ALTER TABLE "employees" ALTER COLUMN "roles" TYPE "Role"[] USING (array_remove("roles"::text[], 'HR')::"Role"[]);
ALTER TABLE "employees" ALTER COLUMN "roles" SET DEFAULT ARRAY[]::"Role"[];
DROP TYPE "Role_old";
