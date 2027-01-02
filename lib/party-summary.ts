import {Prisma} from '@/generated/prisma/client';
import {prisma} from './prisma';

type Totals = {id: number; annualCount: number; annualAmount: number; paid: number; openCount: number; openAmount: number};

// Aggregate each document once, even when it has multiple partial payments.
// Only annual figures are scoped to the accounting year. Debt can span years.
export async function partySummaries(kind: 'supplier' | 'employee' | 'customer', workspaceId: number, companyId: number, year: number) {
  const party = kind === 'supplier' ? Prisma.sql`e."supplierId"` : Prisma.sql`e."employeeId"`;
  const documents = kind === 'customer' ? Prisma.sql`
    SELECT i."customerId" AS id, i."billingYear" AS year, i.amount, i."isCredited" AS closed,
           COALESCE(sum(c.amount), 0) AS paid
    FROM "Income" i LEFT JOIN "IncomeCredit" c ON c."incomeId" = i.id
    WHERE i."workspaceId" = ${workspaceId} AND i."companyId" = ${companyId} AND i."customerId" IS NOT NULL
      AND (i."billingYear" = ${year} OR NOT i."isCredited")
    GROUP BY i.id
  ` : Prisma.sql`
    SELECT ${party} AS id, e.year, e.amount, false AS closed, COALESCE(sum(p.amount), 0) AS paid
    FROM "Expense" e LEFT JOIN "ExpensePayment" p ON p."expenseId" = e.id
    WHERE e."workspaceId" = ${workspaceId} AND e."companyId" = ${companyId} AND ${party} IS NOT NULL
    GROUP BY e.id
  `;
  const totals = await prisma.$queryRaw<Totals[]>`
    SELECT id, (count(*) FILTER (WHERE year = ${year}))::int AS "annualCount",
      COALESCE(sum(amount) FILTER (WHERE year = ${year}), 0)::float8 AS "annualAmount",
      COALESCE(sum(paid) FILTER (WHERE year = ${year}), 0)::float8 AS paid,
      (count(*) FILTER (WHERE NOT closed AND amount > paid))::int AS "openCount",
      COALESCE(sum(greatest(amount - paid, 0)) FILTER (WHERE NOT closed), 0)::float8 AS "openAmount"
    FROM (${documents}) AS documents GROUP BY id
  `;
  return new Map(totals.map(row => [row.id, row]));
}
