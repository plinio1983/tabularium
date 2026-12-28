CREATE TABLE "TaxAuthority" (
  "id" SERIAL NOT NULL,
  "workspaceId" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'FISCAL',
  "defaultDescription" TEXT,
  "defaultExpenseCategoryId" INTEGER,
  "iban" TEXT,
  "notes" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "isSystemDefault" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TaxAuthority_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Expense" ADD COLUMN "taxAuthorityId" INTEGER;
CREATE UNIQUE INDEX "TaxAuthority_workspaceId_name_key" ON "TaxAuthority"("workspaceId", "name");
CREATE INDEX "TaxAuthority_workspaceId_isActive_idx" ON "TaxAuthority"("workspaceId", "isActive");
CREATE INDEX "TaxAuthority_defaultExpenseCategoryId_idx" ON "TaxAuthority"("defaultExpenseCategoryId");
CREATE INDEX "Expense_taxAuthorityId_idx" ON "Expense"("taxAuthorityId");
ALTER TABLE "TaxAuthority" ADD CONSTRAINT "TaxAuthority_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TaxAuthority" ADD CONSTRAINT "TaxAuthority_defaultExpenseCategoryId_fkey" FOREIGN KEY ("defaultExpenseCategoryId") REFERENCES "ExpenseCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_taxAuthorityId_fkey" FOREIGN KEY ("taxAuthorityId") REFERENCES "TaxAuthority"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "TaxAuthority" ("workspaceId", "name", "kind", "defaultExpenseCategoryId", "isSystemDefault", "updatedAt")
SELECT w."id", defaults."name", defaults."kind", c."id", true, CURRENT_TIMESTAMP
FROM "Workspace" w
CROSS JOIN (VALUES
  ('Agenzia delle Entrate', 'FISCAL'), ('INPS', 'SOCIAL_SECURITY'),
  ('INAIL', 'INSURANCE'), ('Comune', 'LOCAL'), ('Regione', 'LOCAL'),
  ('Camera di Commercio', 'LOCAL'), ('Agenzia delle Entrate-Riscossione', 'COLLECTION'),
  ('Altro ente', 'OTHER')
) AS defaults("name", "kind")
LEFT JOIN "ExpenseCategory" c ON c."workspaceId" = w."id" AND c."code" = 'TAX'
ON CONFLICT ("workspaceId", "name") DO NOTHING;

-- Conserva gli enti già usati nelle vecchie imposte, senza lasciarli nell'anagrafica fornitori.
INSERT INTO "TaxAuthority" ("workspaceId", "name", "kind", "isSystemDefault", "updatedAt")
SELECT DISTINCT e."workspaceId", e."merchant", 'OTHER', false, CURRENT_TIMESTAMP
FROM "Expense" e
WHERE e."expenseType" = 'TAX_CONTRIBUTION' AND e."workspaceId" IS NOT NULL AND trim(e."merchant") <> ''
ON CONFLICT ("workspaceId", "name") DO NOTHING;

UPDATE "Expense" e
SET "taxAuthorityId" = a."id", "supplierId" = NULL
FROM "TaxAuthority" a
WHERE e."expenseType" = 'TAX_CONTRIBUTION'
  AND e."workspaceId" = a."workspaceId"
  AND e."merchant" = a."name";
