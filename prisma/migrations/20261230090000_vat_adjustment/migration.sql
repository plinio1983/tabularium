CREATE TABLE "VatAdjustment" (
    "id" SERIAL PRIMARY KEY,
    "companyId" INTEGER NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "workspaceId" INTEGER NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "year" INTEGER NOT NULL,
    "quarter" INTEGER NOT NULL CHECK ("quarter" BETWEEN 1 AND 4),
    "calculatedVat" DECIMAL(16,2) NOT NULL,
    "referenceVat" DECIMAL(16,2) NOT NULL,
    "adjustmentAmount" DECIMAL(17,2) NOT NULL,
    "notes" TEXT,
    "attachmentName" TEXT,
    "attachment" BYTEA,
    "version" INTEGER NOT NULL DEFAULT 1,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CHECK ("adjustmentAmount" = "referenceVat" - "calculatedVat")
);
CREATE UNIQUE INDEX "VatAdjustment_workspaceId_companyId_year_quarter_key"
  ON "VatAdjustment"("workspaceId", "companyId", "year", "quarter");
