ALTER TABLE "Customer" ADD COLUMN "defaultSalesChannelId" INTEGER;

CREATE INDEX "Customer_defaultSalesChannelId_idx" ON "Customer"("defaultSalesChannelId");

ALTER TABLE "Customer"
ADD CONSTRAINT "Customer_defaultSalesChannelId_fkey"
FOREIGN KEY ("defaultSalesChannelId") REFERENCES "IncomeSalesChannel"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
