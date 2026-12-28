ALTER TABLE "ExpensePayment"
DROP COLUMN "paidBy";

ALTER TABLE "Expense"
DROP COLUMN "paidByCurrentAccount",
DROP COLUMN "paidBy";

DROP TYPE "PaidBy";
