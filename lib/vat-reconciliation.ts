import type {Prisma} from '@/generated/prisma/client';
import {prisma} from './prisma';
import {computeVatBalance} from './reports';
import {vatCents, type VatQuarter, type VatRevision} from './vat-adjustment';

type Scope = {workspaceId: number; companyId: number};
type Quarter = {year: number; quarter: number};

// Compare the fiscal liability before payments, even when the dashboard uses cash estimates.
export async function fiscalQuarterValues(db: Prisma.TransactionClient, scope: Scope, periods: Quarter[]) {
  if (!periods.length) return [];
  const [income, expenses] = await Promise.all([
    db.income.findMany({
      where: {...scope, isFiscal: true, OR: periods.map(({year, quarter}) => ({
        billingYear: year, billingMonth: {gte: quarter * 3 - 2, lte: quarter * 3},
      }))},
      select: {billingYear: true, billingMonth: true, amount: true, vatRate: true, isFiscal: true,
        incomeType: true, proformaVat: true, receiptVatAmount: true},
    }),
    db.expense.findMany({
      where: {...scope, AND: [{OR: [{isDeclared: true}, {expenseType: 'VAT_SETTLEMENT'}]},
        {OR: periods.map(({year, quarter}) => ({year, month: {gte: quarter * 3 - 2, lte: quarter * 3}}))}]},
      select: {year: true, month: true, expenseType: true, amount: true, isDeclared: true, vatRate: true,
        payments: {select: {amount: true}}},
    }),
  ]);
  return periods.map(({year, quarter}) => {
    const balance = computeVatBalance(
      income.filter(i => i.billingYear === year && Math.ceil(i.billingMonth / 3) === quarter),
      expenses.filter(e => e.year === year && Math.ceil(e.month / 3) === quarter), undefined, true);
    return {year, quarter, generated: balance.generated, deductible: balance.deductible, calculated: vatCents(balance.generated - balance.deductible), settled: vatCents(balance.settled)};
  });
}

export async function dashboardVatChecks(scope: Scope) {
  const active = await prisma.vatAdjustment.findMany({
    where: {...scope, cancelledAt: null}, select: {year: true, quarter: true, calculatedVat: true},
    orderBy: [{year: 'desc'}, {quarter: 'desc'}],
  });
  const values = await fiscalQuarterValues(prisma, scope, active);
  return values.map((v, index) => ({...v, changed: v.calculated !== vatCents(Number(active[index].calculatedVat))}));
}

export async function vatQuarters(scope: Scope, year: number, quarters: number[], editable: boolean): Promise<VatQuarter[]> {
  if (!quarters.length) return [];
  const [entries, values] = await Promise.all([
    prisma.vatAdjustment.findMany({
      where: {...scope, year, quarter: {in: quarters}},
      omit: {attachment: true},
    }),
    fiscalQuarterValues(prisma, scope, quarters.map(quarter => ({year, quarter}))),
  ]);
  const logs = editable && entries.length ? await prisma.auditLog.findMany({
    where: {workspaceId: scope.workspaceId, entityType: 'VatAdjustment', entityId: {in: entries.map(e => String(e.id))}},
    select: {entityId: true, metadata: true, action: true, createdAt: true, user: {select: {name: true, email: true}}},
    orderBy: {id: 'desc'},
  }) : [];
  return values.map(value => {
    const record = entries.find(e => e.quarter === value.quarter);
    const history = logs.filter(log => log.entityId === String(record?.id)).map(log => ({
      ...log.metadata as Pick<VatRevision, 'reference'|'calculated'|'settled'|'notes'|'attachmentName'>,
      author: log.user.name || log.user.email, date: log.createdAt.toISOString(), action: log.action,
    }));
    return {...value, companyId: scope.companyId, editable, entry: record ? {
      id: record.id, version: record.version, cancelled: !!record.cancelledAt,
      calculated: vatCents(Number(record.calculatedVat)), reference: vatCents(Number(record.referenceVat)),
      notes: editable ? record.notes ?? '' : '', attachmentName: editable ? record.attachmentName : null, history,
    } : null};
  });
}
