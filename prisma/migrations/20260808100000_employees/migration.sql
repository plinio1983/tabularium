CREATE TYPE "EmployeeStatus" AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TABLE "Employee" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER NOT NULL,
    "companyId" INTEGER NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "taxCode" TEXT,
    "employeeCode" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "iban" TEXT,
    "hiredAt" TIMESTAMP(3),
    "terminatedAt" TIMESTAMP(3),
    "status" "EmployeeStatus" NOT NULL DEFAULT 'ACTIVE',
    "internalNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Employee_companyId_employeeCode_key" ON "Employee"("companyId", "employeeCode");
CREATE INDEX "Employee_workspaceId_companyId_idx" ON "Employee"("workspaceId", "companyId");
CREATE INDEX "Employee_companyId_status_lastName_firstName_idx" ON "Employee"("companyId", "status", "lastName", "firstName");
CREATE INDEX "Employee_taxCode_idx" ON "Employee"("taxCode");

ALTER TABLE "Employee" ADD CONSTRAINT "Employee_workspaceId_fkey"
FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Employee" ADD CONSTRAINT "Employee_companyId_fkey"
FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Employee" ADD CONSTRAINT "Employee_employment_dates_check"
CHECK ("terminatedAt" IS NULL OR "hiredAt" IS NULL OR "terminatedAt" >= "hiredAt");
