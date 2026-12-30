import {prisma} from './prisma';
import type {VatPeriod} from './vat-adjustment';

export async function activeVatDeltas(periods: VatPeriod[], workspaceId?: number, companyId?: number) {
  const closing = periods.filter(p => p.month % 3 === 0);
  if (!workspaceId || !companyId || !closing.length) return [];
  const rows = await prisma.vatAdjustment.findMany({
    where: {workspaceId, companyId, cancelledAt: null, OR: closing.map(p => ({year: p.year, quarter: p.month / 3}))},
    select: {year: true, quarter: true, adjustmentAmount: true},
  });
  return rows.map(row => ({...row, adjustmentAmount: Number(row.adjustmentAmount)}));
}
