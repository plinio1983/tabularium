ALTER TABLE "Income" ADD COLUMN "receiptCreatorId" INTEGER
    REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Only an unambiguous original creation event establishes authorship.
WITH creators AS (
  SELECT i.id, min(a."userId") AS creator
  FROM "Income" i JOIN "AuditLog" a
    ON a."workspaceId" = i."workspaceId" AND a."entityId" = i.id::text
    AND a."entityType" = 'CashRegisterReceipt' AND a.action = 'CREATE'
  WHERE i."incomeType" = 'CASH_REGISTER'
  GROUP BY i.id, i."cashRegisterRequestId"
  HAVING count(DISTINCT a."userId") = 1
    AND bool_and((a.metadata->>'requestId') IS NOT DISTINCT FROM i."cashRegisterRequestId")
)
UPDATE "Income" i SET "receiptCreatorId" = creators.creator
FROM creators WHERE i.id = creators.id;

CREATE INDEX "Income_companyId_receiptCreatorId_id_idx" ON "Income"("companyId","receiptCreatorId","id");
