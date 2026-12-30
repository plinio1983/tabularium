import {prisma} from './prisma';

/** Years with company records or movements, including gaps in the history. */
export async function getReportDataYears(workspaceId: number, companyId: number, currentYear: number, timeZone: string) {
  const rows = await prisma.$queryRaw<Array<{year: number}>>`
    SELECT year FROM (
      SELECT year FROM "Expense" WHERE "workspaceId" = ${workspaceId} AND "companyId" = ${companyId}
      UNION SELECT year FROM "VatAdjustment" WHERE "workspaceId" = ${workspaceId} AND "companyId" = ${companyId}
      UNION SELECT extract(year FROM "receivedDate")::int FROM "Expense" WHERE "workspaceId" = ${workspaceId} AND "companyId" = ${companyId}
      UNION SELECT "billingYear" FROM "Income" WHERE "workspaceId" = ${workspaceId} AND "companyId" = ${companyId}
      UNION SELECT extract(year FROM "orderDate")::int FROM "Income" WHERE "workspaceId" = ${workspaceId} AND "companyId" = ${companyId}
      UNION SELECT extract(year FROM "dueDate")::int FROM "Income" WHERE "workspaceId" = ${workspaceId} AND "companyId" = ${companyId} AND "isCredited" = false
      UNION SELECT extract(year FROM p."paymentDate")::int FROM "ExpensePayment" p JOIN "Expense" e ON e.id = p."expenseId" WHERE e."workspaceId" = ${workspaceId} AND e."companyId" = ${companyId}
      UNION SELECT extract(year FROM ((c."creditDate" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}))::int FROM "IncomeCredit" c JOIN "Income" i ON i.id = c."incomeId" WHERE i."workspaceId" = ${workspaceId} AND i."companyId" = ${companyId}
    ) available WHERE year BETWEEN 1 AND ${currentYear} ORDER BY year DESC
  `;
  return rows.map(row => row.year);
}
