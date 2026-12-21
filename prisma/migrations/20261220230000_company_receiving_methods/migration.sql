BEGIN;
CREATE TABLE "CompanyReceivingMethod" (
    "companyId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "bankName" TEXT,
    "iban" TEXT,
    "holder" TEXT,
    "bic" TEXT,
    "details" TEXT,
    CONSTRAINT "CompanyReceivingMethod_pkey" PRIMARY KEY ("companyId", "position"),
    CONSTRAINT "CompanyReceivingMethod_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Preserve any explicitly linked accounts, without exposing other workspace banks.
INSERT INTO "CompanyReceivingMethod" ("companyId","position","method","bankName","iban","holder","bic")
SELECT a."companyId", ROW_NUMBER() OVER (PARTITION BY a."companyId" ORDER BY a."bankId") - 1,
       'Bonifico bancario', b."name", b."iban", a."holder", a."bic"
FROM "CompanyBank" a JOIN "Bank" b ON b."id" = a."bankId";
DROP TABLE "CompanyBank";
COMMIT;
