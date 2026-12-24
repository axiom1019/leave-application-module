-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'RECORDS';

-- CreateTable
CREATE TABLE "personal_records" (
    "employee_id" UUID NOT NULL,
    "birth_date" DATE,
    "birth_place" VARCHAR(120) NOT NULL DEFAULT '',
    "sex" VARCHAR(10) NOT NULL DEFAULT '',
    "civil_status" VARCHAR(20) NOT NULL DEFAULT '',
    "citizenship" VARCHAR(60) NOT NULL DEFAULT '',
    "blood_type" VARCHAR(3) NOT NULL DEFAULT '',
    "residential_address" VARCHAR(300) NOT NULL DEFAULT '',
    "permanent_address" VARCHAR(300) NOT NULL DEFAULT '',
    "mobile" VARCHAR(30) NOT NULL DEFAULT '',
    "telephone" VARCHAR(30) NOT NULL DEFAULT '',
    "employee_no" VARCHAR(30) NOT NULL DEFAULT '',
    "umid" VARCHAR(30) NOT NULL DEFAULT '',
    "pagibig" VARCHAR(30) NOT NULL DEFAULT '',
    "philhealth" VARCHAR(30) NOT NULL DEFAULT '',
    "philsys" VARCHAR(30) NOT NULL DEFAULT '',
    "tin" VARCHAR(30) NOT NULL DEFAULT '',
    "emergency_name" VARCHAR(120) NOT NULL DEFAULT '',
    "emergency_relation" VARCHAR(60) NOT NULL DEFAULT '',
    "emergency_phone" VARCHAR(30) NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_id" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "personal_records_pkey" PRIMARY KEY ("employee_id")
);

-- CreateTable
CREATE TABLE "service_entries" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "date_from" DATE NOT NULL,
    "date_to" DATE,
    "position" VARCHAR(120) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "salary" VARCHAR(30) NOT NULL DEFAULT '',
    "station" VARCHAR(120) NOT NULL DEFAULT '',
    "remarks" VARCHAR(200) NOT NULL DEFAULT '',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "service_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "eligibilities" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "rating" VARCHAR(20) NOT NULL DEFAULT '',
    "exam_date" DATE,
    "exam_place" VARCHAR(120) NOT NULL DEFAULT '',
    "license_number" VARCHAR(40) NOT NULL DEFAULT '',
    "valid_until" DATE,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "eligibilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personnel_documents" (
    "id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "kind" VARCHAR(30) NOT NULL,
    "title" VARCHAR(160) NOT NULL DEFAULT '',
    "document_date" DATE,
    "file_key" VARCHAR(300) NOT NULL,
    "mime_type" VARCHAR(40) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "personnel_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "service_entries_employee_id_date_from_idx" ON "service_entries"("employee_id", "date_from");

-- CreateIndex
CREATE INDEX "eligibilities_employee_id_idx" ON "eligibilities"("employee_id");

-- CreateIndex
CREATE INDEX "personnel_documents_employee_id_idx" ON "personnel_documents"("employee_id");

-- AddForeignKey
ALTER TABLE "personal_records" ADD CONSTRAINT "personal_records_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_entries" ADD CONSTRAINT "service_entries_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eligibilities" ADD CONSTRAINT "eligibilities_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personnel_documents" ADD CONSTRAINT "personnel_documents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
