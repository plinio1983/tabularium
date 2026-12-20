ALTER TABLE "Income" ADD COLUMN "proformaNumber" TEXT,
    ADD COLUMN "proforma" JSONB,
    ADD COLUMN "proformaVat" DECIMAL(12,2);
CREATE UNIQUE INDEX "Income_companyId_proformaNumber_key" ON "Income"("companyId","proformaNumber");
CREATE TABLE "ProformaCounter" (
    "companyId" INTEGER NOT NULL REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "year" INTEGER NOT NULL,
    "lastNumber" INTEGER NOT NULL,
    PRIMARY KEY ("companyId","year")
);
ALTER TABLE "Customer" ADD COLUMN "address" TEXT;
ALTER TABLE "Bank" ADD COLUMN "iban" TEXT;
