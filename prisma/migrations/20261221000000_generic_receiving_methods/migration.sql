BEGIN;
ALTER TABLE "CompanyReceivingMethod"
  ADD COLUMN "paymentMethodId" INTEGER,
  ADD COLUMN "name" TEXT,
  ADD COLUMN "fields" JSONB,
  ADD COLUMN "notes" TEXT;
UPDATE "CompanyReceivingMethod" r SET
  "paymentMethodId" = (
    SELECT p.id FROM "PaymentMethod" p JOIN "Company" c ON c."workspaceId" = p."workspaceId"
    WHERE c.id = r."companyId" AND p.kind IN ('INCOME','BOTH')
      AND (lower(p.name) = lower(r.method) OR (r.iban IS NOT NULL AND lower(p.name) = 'bonifico'))
    ORDER BY (lower(p.name) = lower(r.method)) DESC, p.id LIMIT 1
  ),
  "fields" = (SELECT jsonb_agg(jsonb_build_object('label',label,'value',value))
    FROM (VALUES ('Banca',r."bankName"),('Beneficiario',r.holder),('IBAN',r.iban),
                 ('BIC/SWIFT',r.bic),('Indicazioni',r.details)) AS f(label,value)
    WHERE value IS NOT NULL AND value <> '');
-- Reject unmatched legacy rows instead of assigning them to an unrelated method.
ALTER TABLE "CompanyReceivingMethod"
  ALTER COLUMN "paymentMethodId" SET NOT NULL,
  ALTER COLUMN "fields" SET NOT NULL,
  ADD CONSTRAINT "CompanyReceivingMethod_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "PaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  DROP COLUMN "method", DROP COLUMN "bankName", DROP COLUMN "iban", DROP COLUMN "holder", DROP COLUMN "bic", DROP COLUMN "details";
CREATE INDEX "CompanyReceivingMethod_paymentMethodId_idx" ON "CompanyReceivingMethod"("paymentMethodId");
COMMIT;
