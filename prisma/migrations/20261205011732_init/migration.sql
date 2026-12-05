-- CreateEnum
CREATE TYPE "Role" AS ENUM ('DIVISION_CHIEF', 'SUPERVISING_AO', 'CAO', 'REGIONAL_DIRECTOR', 'HR', 'ADMIN');

-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('REGULAR', 'COS');

-- CreateEnum
CREATE TYPE "WorkSchedule" AS ENUM ('STANDARD', 'COMPRESSED');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('PENDING', 'FOR_FILING', 'FORWARDED', 'APPROVED', 'DISAPPROVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "LeaveType" AS ENUM ('VL', 'FL', 'SL', 'ML', 'PL', 'SPL', 'SOLO', 'STUDY', 'VAWC', 'REHAB', 'SLBW', 'SEL', 'ADOPT', 'OTHERS', 'CTO', 'WELLNESS', 'HOME');

-- CreateEnum
CREATE TYPE "StepSignatory" AS ENUM ('DIVISION_CHIEF', 'SUPERVISING_AO', 'CAO', 'REGIONAL_DIRECTOR');

-- CreateEnum
CREATE TYPE "Section" AS ENUM ('S7A', 'S7B', 'S7C');

-- CreateEnum
CREATE TYPE "SignMethod" AS ENUM ('PAPER', 'ESIGN');

-- CreateEnum
CREATE TYPE "SignDecision" AS ENUM ('CERTIFIED', 'FOR_APPROVAL', 'FOR_DISAPPROVAL', 'APPROVED', 'DISAPPROVED');

-- CreateTable
CREATE TABLE "employees" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "google_subject" VARCHAR(255),
    "last_name" VARCHAR(80) NOT NULL,
    "first_name" VARCHAR(80) NOT NULL,
    "middle_name" VARCHAR(80) NOT NULL DEFAULT '',
    "division_id" UUID NOT NULL,
    "position" VARCHAR(120) NOT NULL,
    "salary" VARCHAR(30) NOT NULL DEFAULT '',
    "employment_type" "EmploymentType" NOT NULL DEFAULT 'REGULAR',
    "solo_parent" BOOLEAN NOT NULL DEFAULT false,
    "work_schedule" "WorkSchedule" NOT NULL DEFAULT 'STANDARD',
    "roles" "Role"[] DEFAULT ARRAY[]::"Role"[],
    "signature_file_id" VARCHAR(200),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "divisions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "chief_employee_id" UUID,
    "no_chief" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "divisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" VARCHAR(20) NOT NULL,
    "applicant_id" UUID NOT NULL,
    "filed_on" DATE NOT NULL,
    "filed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "office" VARCHAR(120) NOT NULL,
    "division_id" UUID NOT NULL,
    "last_name" VARCHAR(80) NOT NULL,
    "first_name" VARCHAR(80) NOT NULL,
    "middle_name" VARCHAR(80) NOT NULL DEFAULT '',
    "position" VARCHAR(120) NOT NULL,
    "salary" VARCHAR(30) NOT NULL DEFAULT '',
    "leave_type" "LeaveType" NOT NULL,
    "leave_type_other" VARCHAR(120) NOT NULL DEFAULT '',
    "details" JSONB NOT NULL DEFAULT '{}',
    "dates" DATE[],
    "working_days" DECIMAL(6,3) NOT NULL,
    "credit_days" DECIMAL(6,3) NOT NULL,
    "commutation_requested" BOOLEAN NOT NULL DEFAULT false,
    "current_step" INTEGER NOT NULL DEFAULT 0,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "hr_remarks" VARCHAR(300) NOT NULL DEFAULT '',
    "filed_by_id" UUID,
    "closed_at" TIMESTAMPTZ(6),
    "cancel_reason" VARCHAR(300) NOT NULL DEFAULT '',
    "pdf_file_id" VARCHAR(200),
    "idempotency_key" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "application_counters" (
    "year" INTEGER NOT NULL,
    "last_value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "application_counters_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "application_steps" (
    "application_id" VARCHAR(20) NOT NULL,
    "step_index" INTEGER NOT NULL,
    "signatory" "StepSignatory" NOT NULL,
    "section" "Section" NOT NULL,

    CONSTRAINT "application_steps_pkey" PRIMARY KEY ("application_id","step_index")
);

-- CreateTable
CREATE TABLE "signatures" (
    "id" UUID NOT NULL,
    "application_id" VARCHAR(20) NOT NULL,
    "step_index" INTEGER NOT NULL,
    "section" "Section" NOT NULL,
    "signatory" "StepSignatory" NOT NULL,
    "signer_id" UUID NOT NULL,
    "signer_title" VARCHAR(120) NOT NULL,
    "method" "SignMethod" NOT NULL,
    "decision" "SignDecision" NOT NULL,
    "reason" VARCHAR(300) NOT NULL DEFAULT '',
    "credits_as_of" DATE,
    "vl_earned" VARCHAR(20) NOT NULL DEFAULT '',
    "vl_less" VARCHAR(20) NOT NULL DEFAULT '',
    "vl_balance" VARCHAR(20) NOT NULL DEFAULT '',
    "sl_earned" VARCHAR(20) NOT NULL DEFAULT '',
    "sl_less" VARCHAR(20) NOT NULL DEFAULT '',
    "sl_balance" VARCHAR(20) NOT NULL DEFAULT '',
    "days_with_pay" VARCHAR(20) NOT NULL DEFAULT '',
    "days_without_pay" VARCHAR(20) NOT NULL DEFAULT '',
    "others_specify" VARCHAR(120) NOT NULL DEFAULT '',
    "signed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by_id" UUID,
    "withdrawn_at" TIMESTAMPTZ(6),

    CONSTRAINT "signatures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oic_assignments" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "remarks" VARCHAR(200) NOT NULL DEFAULT '',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "oic_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holidays" (
    "date" DATE NOT NULL,
    "name" VARCHAR(120) NOT NULL,

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "leave_credits" (
    "employee_id" UUID NOT NULL,
    "as_of" DATE NOT NULL,
    "vl_balance" DECIMAL(8,3) NOT NULL,
    "sl_balance" DECIMAL(8,3) NOT NULL,
    "updated_by_id" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "leave_credits_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "coc_entries" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "earned_on" DATE NOT NULL,
    "hours" DECIMAL(6,1) NOT NULL,
    "reference" VARCHAR(200) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "coc_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule_changes" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "effective_from" DATE NOT NULL,
    "schedule" "WorkSchedule" NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "schedule_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tardiness" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "month" DATE NOT NULL,
    "minutes" INTEGER NOT NULL,
    "remarks" VARCHAR(200) NOT NULL DEFAULT '',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "tardiness_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "key" VARCHAR(60) NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "actor_email" VARCHAR(254) NOT NULL,
    "action" VARCHAR(60) NOT NULL,
    "entity_id" VARCHAR(64) NOT NULL DEFAULT '',
    "detail" JSONB NOT NULL DEFAULT '{}',
    "request_id" VARCHAR(64),

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "csrf_token" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_address" VARCHAR(64),
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sign_in_codes" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "code_hash" CHAR(64) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sign_in_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employees_email_key" ON "employees"("email");

-- CreateIndex
CREATE UNIQUE INDEX "employees_google_subject_key" ON "employees"("google_subject");

-- CreateIndex
CREATE INDEX "employees_division_id_idx" ON "employees"("division_id");

-- CreateIndex
CREATE UNIQUE INDEX "divisions_code_key" ON "divisions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "applications_idempotency_key_key" ON "applications"("idempotency_key");

-- CreateIndex
CREATE INDEX "applications_applicant_id_idx" ON "applications"("applicant_id");

-- CreateIndex
CREATE INDEX "applications_status_idx" ON "applications"("status");

-- CreateIndex
CREATE INDEX "applications_filed_on_idx" ON "applications"("filed_on");

-- CreateIndex
CREATE INDEX "signatures_application_id_step_index_idx" ON "signatures"("application_id", "step_index");

-- CreateIndex
CREATE INDEX "signatures_signer_id_idx" ON "signatures"("signer_id");

-- CreateIndex
CREATE INDEX "oic_assignments_start_date_end_date_idx" ON "oic_assignments"("start_date", "end_date");

-- CreateIndex
CREATE INDEX "coc_entries_employee_id_idx" ON "coc_entries"("employee_id");

-- CreateIndex
CREATE INDEX "schedule_changes_employee_id_effective_from_idx" ON "schedule_changes"("employee_id", "effective_from");

-- CreateIndex
CREATE INDEX "tardiness_employee_id_month_idx" ON "tardiness"("employee_id", "month");

-- CreateIndex
CREATE INDEX "audit_logs_entity_id_idx" ON "audit_logs"("entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_at_idx" ON "audit_logs"("at");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_employee_id_idx" ON "sessions"("employee_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "sign_in_codes_email_created_at_idx" ON "sign_in_codes"("email", "created_at");

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_division_id_fkey" FOREIGN KEY ("division_id") REFERENCES "divisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "divisions" ADD CONSTRAINT "divisions_chief_employee_id_fkey" FOREIGN KEY ("chief_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_applicant_id_fkey" FOREIGN KEY ("applicant_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_division_id_fkey" FOREIGN KEY ("division_id") REFERENCES "divisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_steps" ADD CONSTRAINT "application_steps_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signatures" ADD CONSTRAINT "signatures_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signatures" ADD CONSTRAINT "signatures_signer_id_fkey" FOREIGN KEY ("signer_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signatures" ADD CONSTRAINT "signatures_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oic_assignments" ADD CONSTRAINT "oic_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_credits" ADD CONSTRAINT "leave_credits_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coc_entries" ADD CONSTRAINT "coc_entries_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule_changes" ADD CONSTRAINT "schedule_changes_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tardiness" ADD CONSTRAINT "tardiness_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------- Added by hand (Prisma can't describe these two rules in schema.prisma) ----------

-- Only one active signature per step of an application. Withdrawn signatures (withdrawn_at set) are kept
-- for the record and don't count. If two signers act at the same moment, the second one is refused.
CREATE UNIQUE INDEX "signatures_one_active_per_step"
  ON "signatures" ("application_id", "step_index")
  WHERE "withdrawn_at" IS NULL;

-- The audit log is append-only: entries are written once and never changed or deleted, by anyone using the
-- database, including the app itself (same rule as document-routing, audit finding F-17).
CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only: % is not allowed', TG_OP USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER audit_logs_append_only
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
