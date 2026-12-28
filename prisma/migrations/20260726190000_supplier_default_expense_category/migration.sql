ALTER TABLE "Supplier"
ADD COLUMN "defaultExpenseCategoryId" INTEGER;

CREATE INDEX "Supplier_defaultExpenseCategoryId_idx"
ON "Supplier"("defaultExpenseCategoryId");

ALTER TABLE "Supplier"
ADD CONSTRAINT "Supplier_defaultExpenseCategoryId_fkey"
FOREIGN KEY ("defaultExpenseCategoryId")
REFERENCES "ExpenseCategory"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;
