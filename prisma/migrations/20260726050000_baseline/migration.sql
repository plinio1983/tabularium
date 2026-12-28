-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "CompanyCode" AS ENUM ('HM', 'TS', 'OTHER');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('DA_PAGARE', 'COMPLETATO', 'PAGATO_PARZIALMENTE');

-- CreateEnum
CREATE TYPE "PaidBy" AS ENUM ('HERBAL_MARKET', 'ALTRO_OPERATORE');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('NONE', 'YES', 'NO', 'OK', 'KO', 'NON_PREVISTA', 'IN_ATTESA', 'INVIATA_SDI', 'CONTESTAZIONE', 'RICEVUTA');

-- CreateEnum
CREATE TYPE "WorkspaceRole" AS ENUM ('OWNER', 'ADMIN', 'ACCOUNTANT', 'VIEWER');

-- CreateEnum
CREATE TYPE "ExpenseType" AS ENUM ('STANDARD', 'VAT_SETTLEMENT');

-- CreateEnum
CREATE TYPE "SupplierSystemRole" AS ENUM ('VAT_SETTLEMENT');

-- CreateEnum
CREATE TYPE "CustomerSystemRole" AS ENUM ('DEFAULT', 'CASH_REGISTER');

-- CreateEnum
CREATE TYPE "PaymentMethodSystemRole" AS ENUM ('CASH');

-- CreateEnum
CREATE TYPE "IncomeType" AS ENUM ('STANDARD', 'CASH_REGISTER');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "googleId" TEXT,
    "googleEmailVerified" BOOLEAN NOT NULL DEFAULT false,
    "name" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isSystemAdmin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Workspace" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "vatSettlementCategoryId" INTEGER,
    "cashRegisterIncomeCategoryId" INTEGER,
    "cashRegisterSalesChannelId" INTEGER,
    "cashRegisterPrimaryPaymentMethodId" INTEGER,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkspaceMember" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "role" "WorkspaceRole" NOT NULL DEFAULT 'VIEWER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkspaceMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthSession" (
    "id" SERIAL NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "workspaceId" INTEGER,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Company" (
    "id" SERIAL NOT NULL,
    "code" "CompanyCode" NOT NULL,
    "name" TEXT NOT NULL,
    "workspaceId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseCategory" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT,
    "workspaceId" INTEGER,

    CONSTRAINT "ExpenseCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncomeCategory" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT,
    "workspaceId" INTEGER NOT NULL,

    CONSTRAINT "IncomeCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncomeSalesChannel" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT,
    "workspaceId" INTEGER NOT NULL,

    CONSTRAINT "IncomeSalesChannel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bank" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT,
    "isFallback" BOOLEAN NOT NULL DEFAULT false,
    "workspaceId" INTEGER,

    CONSTRAINT "Bank_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentMethod" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'BOTH',
    "isFallback" BOOLEAN NOT NULL DEFAULT false,
    "systemRole" "PaymentMethodSystemRole",
    "workspaceId" INTEGER,
    "cashRegisterEnabled" BOOLEAN NOT NULL DEFAULT false,
    "cashRegisterDefaultBankId" INTEGER,

    CONSTRAINT "PaymentMethod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" SERIAL NOT NULL,
    "businessName" TEXT NOT NULL,
    "email" TEXT,
    "vatNumber" TEXT,
    "iban" TEXT,
    "pec" TEXT,
    "taxCodeSdi" TEXT,
    "alias" TEXT,
    "internalNotes" TEXT,
    "systemRole" "SupplierSystemRole",
    "workspaceId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" SERIAL NOT NULL,
    "businessName" TEXT NOT NULL,
    "alias" TEXT,
    "email" TEXT,
    "vatNumber" TEXT,
    "taxCodeSdi" TEXT,
    "pec" TEXT,
    "iban" TEXT,
    "swift" TEXT,
    "internalNotes" TEXT,
    "systemRole" "CustomerSystemRole",
    "workspaceId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringExpense" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER,
    "startDate" TIMESTAMP(3) NOT NULL,
    "cadence" TEXT NOT NULL,
    "dueDay" INTEGER,
    "dueMonth" INTEGER,
    "isAutomaticPayment" BOOLEAN NOT NULL DEFAULT false,
    "billingPeriodMode" TEXT NOT NULL DEFAULT 'SAME_MONTH',
    "billingMonth" INTEGER,
    "merchant" TEXT NOT NULL,
    "supplierId" INTEGER,
    "categoryId" INTEGER,
    "description" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "vatRate" DECIMAL(5,2) NOT NULL DEFAULT 22,
    "isDeclared" BOOLEAN NOT NULL DEFAULT true,
    "hasElectronicInvoice" BOOLEAN NOT NULL DEFAULT true,
    "paymentMethodId" INTEGER,
    "bankId" INTEGER,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RecurringExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER,
    "receivedDate" TIMESTAMP(3),
    "merchant" TEXT NOT NULL,
    "supplierId" INTEGER NOT NULL,
    "categoryId" INTEGER,
    "description" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "expenseType" "ExpenseType" NOT NULL DEFAULT 'STANDARD',
    "paymentDate" TIMESTAMP(3),
    "dueDate" TIMESTAMP(3),
    "vatRate" DECIMAL(5,2) NOT NULL DEFAULT 22,
    "isComplete" BOOLEAN NOT NULL DEFAULT false,
    "isDeclared" BOOLEAN NOT NULL DEFAULT true,
    "hasElectronicInvoice" BOOLEAN NOT NULL DEFAULT true,
    "isRecurring" BOOLEAN NOT NULL DEFAULT false,
    "isAutomaticPayment" BOOLEAN NOT NULL DEFAULT false,
    "invoiceStatus" "InvoiceStatus" NOT NULL DEFAULT 'IN_ATTESA',
    "companyId" INTEGER,
    "paidByCurrentAccount" BOOLEAN NOT NULL DEFAULT false,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "notes" TEXT,
    "paymentStatus" "PaymentStatus" NOT NULL DEFAULT 'DA_PAGARE',
    "paidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "paidBy" "PaidBy" NOT NULL DEFAULT 'HERBAL_MARKET',
    "invoiceDocumentPath" TEXT,
    "recurringExpenseId" INTEGER,
    "recurringExpensePeriodKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpensePayment" (
    "id" SERIAL NOT NULL,
    "expenseId" INTEGER NOT NULL,
    "paymentDate" TIMESTAMP(3),
    "paymentMethodId" INTEGER NOT NULL,
    "bankId" INTEGER,
    "amount" DECIMAL(12,2) NOT NULL,
    "paidBy" "PaidBy" NOT NULL DEFAULT 'HERBAL_MARKET',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpensePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseAttachment" (
    "id" SERIAL NOT NULL,
    "expenseId" INTEGER NOT NULL,
    "originalName" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthlyRevenue" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER,
    "companyId" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "webAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "shopAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "noInvoiceAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "totalOrders" INTEGER,
    "inps" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "accountant" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tari" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 28,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyRevenue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Income" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER,
    "customerId" INTEGER,
    "salesChannelId" INTEGER NOT NULL,
    "incomeCategoryId" INTEGER NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "paymentMethodId" INTEGER NOT NULL,
    "creditBankId" INTEGER NOT NULL,
    "orderDate" TIMESTAMP(3),
    "creditDate" TIMESTAMP(3) NOT NULL,
    "isCredited" BOOLEAN NOT NULL DEFAULT true,
    "billingMonth" INTEGER NOT NULL DEFAULT 1,
    "billingYear" INTEGER NOT NULL DEFAULT 2026,
    "isFiscal" BOOLEAN NOT NULL DEFAULT true,
    "invoiceStatus" TEXT,
    "vatRate" DECIMAL(5,2) NOT NULL DEFAULT 22,
    "notes" TEXT,
    "incomeType" "IncomeType" NOT NULL DEFAULT 'STANDARD',
    "cashRegisterRequestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Income_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

-- CreateIndex
CREATE INDEX "Workspace_ownerId_idx" ON "Workspace"("ownerId");

-- CreateIndex
CREATE INDEX "Workspace_vatSettlementCategoryId_idx" ON "Workspace"("vatSettlementCategoryId");

-- CreateIndex
CREATE INDEX "Workspace_cashRegisterIncomeCategoryId_idx" ON "Workspace"("cashRegisterIncomeCategoryId");

-- CreateIndex
CREATE INDEX "Workspace_cashRegisterSalesChannelId_idx" ON "Workspace"("cashRegisterSalesChannelId");

-- CreateIndex
CREATE INDEX "Workspace_cashRegisterPrimaryPaymentMethodId_idx" ON "Workspace"("cashRegisterPrimaryPaymentMethodId");

-- CreateIndex
CREATE INDEX "WorkspaceMember_userId_idx" ON "WorkspaceMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceMember_workspaceId_userId_key" ON "WorkspaceMember"("workspaceId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "AuthSession_tokenHash_key" ON "AuthSession"("tokenHash");

-- CreateIndex
CREATE INDEX "AuthSession_userId_idx" ON "AuthSession"("userId");

-- CreateIndex
CREATE INDEX "AuthSession_workspaceId_idx" ON "AuthSession"("workspaceId");

-- CreateIndex
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Company_code_key" ON "Company"("code");

-- CreateIndex
CREATE INDEX "Company_workspaceId_idx" ON "Company"("workspaceId");

-- CreateIndex
CREATE INDEX "ExpenseCategory_workspaceId_idx" ON "ExpenseCategory"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseCategory_workspaceId_code_key" ON "ExpenseCategory"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "IncomeCategory_workspaceId_idx" ON "IncomeCategory"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "IncomeCategory_workspaceId_code_key" ON "IncomeCategory"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "IncomeSalesChannel_workspaceId_idx" ON "IncomeSalesChannel"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "IncomeSalesChannel_workspaceId_code_key" ON "IncomeSalesChannel"("workspaceId", "code");

-- CreateIndex
CREATE INDEX "Bank_workspaceId_idx" ON "Bank"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "Bank_workspaceId_name_key" ON "Bank"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "PaymentMethod_workspaceId_idx" ON "PaymentMethod"("workspaceId");

-- CreateIndex
CREATE INDEX "PaymentMethod_kind_idx" ON "PaymentMethod"("kind");

-- CreateIndex
CREATE INDEX "PaymentMethod_cashRegisterDefaultBankId_idx" ON "PaymentMethod"("cashRegisterDefaultBankId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentMethod_workspaceId_name_key" ON "PaymentMethod"("workspaceId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentMethod_workspaceId_systemRole_key" ON "PaymentMethod"("workspaceId", "systemRole");

-- CreateIndex
CREATE INDEX "Supplier_businessName_idx" ON "Supplier"("businessName");

-- CreateIndex
CREATE INDEX "Supplier_alias_idx" ON "Supplier"("alias");

-- CreateIndex
CREATE INDEX "Supplier_workspaceId_idx" ON "Supplier"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_workspaceId_systemRole_key" ON "Supplier"("workspaceId", "systemRole");

-- CreateIndex
CREATE INDEX "Customer_businessName_idx" ON "Customer"("businessName");

-- CreateIndex
CREATE INDEX "Customer_alias_idx" ON "Customer"("alias");

-- CreateIndex
CREATE INDEX "Customer_workspaceId_idx" ON "Customer"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_workspaceId_systemRole_key" ON "Customer"("workspaceId", "systemRole");

-- CreateIndex
CREATE INDEX "RecurringExpense_workspaceId_idx" ON "RecurringExpense"("workspaceId");

-- CreateIndex
CREATE INDEX "RecurringExpense_startDate_idx" ON "RecurringExpense"("startDate");

-- CreateIndex
CREATE INDEX "RecurringExpense_supplierId_idx" ON "RecurringExpense"("supplierId");

-- CreateIndex
CREATE INDEX "RecurringExpense_isActive_idx" ON "RecurringExpense"("isActive");

-- CreateIndex
CREATE INDEX "RecurringExpense_paymentMethodId_idx" ON "RecurringExpense"("paymentMethodId");

-- CreateIndex
CREATE INDEX "Expense_workspaceId_idx" ON "Expense"("workspaceId");

-- CreateIndex
CREATE INDEX "Expense_year_month_idx" ON "Expense"("year", "month");

-- CreateIndex
CREATE INDEX "Expense_merchant_idx" ON "Expense"("merchant");

-- CreateIndex
CREATE INDEX "Expense_expenseType_idx" ON "Expense"("expenseType");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_recurringExpenseId_recurringExpensePeriodKey_key" ON "Expense"("recurringExpenseId", "recurringExpensePeriodKey");

-- CreateIndex
CREATE INDEX "ExpensePayment_expenseId_idx" ON "ExpensePayment"("expenseId");

-- CreateIndex
CREATE INDEX "ExpensePayment_paymentDate_idx" ON "ExpensePayment"("paymentDate");

-- CreateIndex
CREATE INDEX "ExpensePayment_paymentMethodId_idx" ON "ExpensePayment"("paymentMethodId");

-- CreateIndex
CREATE INDEX "ExpenseAttachment_expenseId_idx" ON "ExpenseAttachment"("expenseId");

-- CreateIndex
CREATE INDEX "MonthlyRevenue_workspaceId_idx" ON "MonthlyRevenue"("workspaceId");

-- CreateIndex
CREATE INDEX "MonthlyRevenue_year_month_idx" ON "MonthlyRevenue"("year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlyRevenue_companyId_year_month_key" ON "MonthlyRevenue"("companyId", "year", "month");

-- CreateIndex
CREATE INDEX "Income_workspaceId_idx" ON "Income"("workspaceId");

-- CreateIndex
CREATE INDEX "Income_customerId_idx" ON "Income"("customerId");

-- CreateIndex
CREATE INDEX "Income_orderDate_idx" ON "Income"("orderDate");

-- CreateIndex
CREATE INDEX "Income_creditDate_idx" ON "Income"("creditDate");

-- CreateIndex
CREATE INDEX "Income_billingYear_billingMonth_idx" ON "Income"("billingYear", "billingMonth");

-- CreateIndex
CREATE INDEX "Income_salesChannelId_idx" ON "Income"("salesChannelId");

-- CreateIndex
CREATE INDEX "Income_incomeCategoryId_idx" ON "Income"("incomeCategoryId");

-- CreateIndex
CREATE INDEX "Income_isFiscal_idx" ON "Income"("isFiscal");

-- CreateIndex
CREATE INDEX "Income_paymentMethodId_idx" ON "Income"("paymentMethodId");

-- CreateIndex
CREATE INDEX "Income_creditBankId_idx" ON "Income"("creditBankId");

-- CreateIndex
CREATE INDEX "Income_incomeType_idx" ON "Income"("incomeType");

-- CreateIndex
CREATE UNIQUE INDEX "Income_workspaceId_cashRegisterRequestId_key" ON "Income"("workspaceId", "cashRegisterRequestId");

-- AddForeignKey
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_vatSettlementCategoryId_fkey" FOREIGN KEY ("vatSettlementCategoryId") REFERENCES "ExpenseCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_cashRegisterIncomeCategoryId_fkey" FOREIGN KEY ("cashRegisterIncomeCategoryId") REFERENCES "IncomeCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_cashRegisterSalesChannelId_fkey" FOREIGN KEY ("cashRegisterSalesChannelId") REFERENCES "IncomeSalesChannel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_cashRegisterPrimaryPaymentMethodId_fkey" FOREIGN KEY ("cashRegisterPrimaryPaymentMethodId") REFERENCES "PaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceMember" ADD CONSTRAINT "WorkspaceMember_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceMember" ADD CONSTRAINT "WorkspaceMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuthSession" ADD CONSTRAINT "AuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuthSession" ADD CONSTRAINT "AuthSession_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseCategory" ADD CONSTRAINT "ExpenseCategory_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncomeCategory" ADD CONSTRAINT "IncomeCategory_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncomeSalesChannel" ADD CONSTRAINT "IncomeSalesChannel_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bank" ADD CONSTRAINT "Bank_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentMethod" ADD CONSTRAINT "PaymentMethod_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentMethod" ADD CONSTRAINT "PaymentMethod_cashRegisterDefaultBankId_fkey" FOREIGN KEY ("cashRegisterDefaultBankId") REFERENCES "Bank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringExpense" ADD CONSTRAINT "RecurringExpense_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringExpense" ADD CONSTRAINT "RecurringExpense_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringExpense" ADD CONSTRAINT "RecurringExpense_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ExpenseCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringExpense" ADD CONSTRAINT "RecurringExpense_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "PaymentMethod"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringExpense" ADD CONSTRAINT "RecurringExpense_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "Bank"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ExpenseCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_recurringExpenseId_fkey" FOREIGN KEY ("recurringExpenseId") REFERENCES "RecurringExpense"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpensePayment" ADD CONSTRAINT "ExpensePayment_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpensePayment" ADD CONSTRAINT "ExpensePayment_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "PaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpensePayment" ADD CONSTRAINT "ExpensePayment_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "Bank"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseAttachment" ADD CONSTRAINT "ExpenseAttachment_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyRevenue" ADD CONSTRAINT "MonthlyRevenue_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyRevenue" ADD CONSTRAINT "MonthlyRevenue_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Income" ADD CONSTRAINT "Income_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Income" ADD CONSTRAINT "Income_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Income" ADD CONSTRAINT "Income_salesChannelId_fkey" FOREIGN KEY ("salesChannelId") REFERENCES "IncomeSalesChannel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Income" ADD CONSTRAINT "Income_incomeCategoryId_fkey" FOREIGN KEY ("incomeCategoryId") REFERENCES "IncomeCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Income" ADD CONSTRAINT "Income_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "PaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Income" ADD CONSTRAINT "Income_creditBankId_fkey" FOREIGN KEY ("creditBankId") REFERENCES "Bank"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
