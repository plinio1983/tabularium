'use server';

import {revalidatePath} from 'next/cache';
import {requireSession} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {validAccountingYear} from '@/lib/accounting-year';
import {yearMonthInTimeZone} from '@/lib/company-time';

export async function saveAccountingYear(companyId: number, year: number) {
  const {membership, company} = await requireSession();
  if (!membership || !company || company.id !== companyId ||
      !validAccountingYear(year, yearMonthInTimeZone(company.timeZone).year)) return false;
  // Update just this company's key so concurrent changes in other companies survive.
  const changed = await prisma.$executeRaw`
    UPDATE "WorkspaceMember"
    SET "accountingYears" = "accountingYears" || jsonb_build_object(${String(companyId)}::text, ${year}::int)
    WHERE id = ${membership.id} AND "workspaceId" = ${company.workspaceId}
  `;
  if (changed) revalidatePath('/', 'layout');
  return changed === 1;
}
