CREATE TABLE "CashRegisterBankRule" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER NOT NULL,
    "paymentMethodId" INTEGER NOT NULL,
    "salesChannelId" INTEGER NOT NULL,
    "bankId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CashRegisterBankRule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CashRegisterBankRule_workspaceId_paymentMethodId_salesChannelId_key"
    ON "CashRegisterBankRule"("workspaceId", "paymentMethodId", "salesChannelId");
CREATE INDEX "CashRegisterBankRule_paymentMethodId_idx" ON "CashRegisterBankRule"("paymentMethodId");
CREATE INDEX "CashRegisterBankRule_salesChannelId_idx" ON "CashRegisterBankRule"("salesChannelId");
CREATE INDEX "CashRegisterBankRule_bankId_idx" ON "CashRegisterBankRule"("bankId");

ALTER TABLE "CashRegisterBankRule"
    ADD CONSTRAINT "CashRegisterBankRule_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CashRegisterBankRule"
    ADD CONSTRAINT "CashRegisterBankRule_paymentMethodId_fkey"
    FOREIGN KEY ("paymentMethodId") REFERENCES "PaymentMethod"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CashRegisterBankRule"
    ADD CONSTRAINT "CashRegisterBankRule_salesChannelId_fkey"
    FOREIGN KEY ("salesChannelId") REFERENCES "IncomeSalesChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CashRegisterBankRule"
    ADD CONSTRAINT "CashRegisterBankRule_bankId_fkey"
    FOREIGN KEY ("bankId") REFERENCES "Bank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "CashRegisterBankRule"
    ("workspaceId", "paymentMethodId", "salesChannelId", "bankId", "createdAt", "updatedAt")
SELECT
    method."workspaceId",
    method.id,
    channel.id,
    method."cashRegisterDefaultBankId",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "PaymentMethod" method
JOIN "IncomeSalesChannel" channel ON channel."workspaceId" = method."workspaceId"
WHERE method."cashRegisterEnabled" = true
  AND method."workspaceId" IS NOT NULL
  AND method."cashRegisterDefaultBankId" IS NOT NULL
ON CONFLICT ("workspaceId", "paymentMethodId", "salesChannelId") DO NOTHING;
