CREATE TABLE "CompanyBank" (
    "companyId" INTEGER NOT NULL,
    "bankId" INTEGER NOT NULL,
    "holder" TEXT,
    "bic" TEXT,
    CONSTRAINT "CompanyBank_pkey" PRIMARY KEY ("companyId", "bankId"),
    CONSTRAINT "CompanyBank_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CompanyBank_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "Bank"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CompanyBank_bankId_idx" ON "CompanyBank"("bankId");
