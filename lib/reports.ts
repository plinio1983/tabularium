import {periodAdjustment, vatBalance as adjustedBalance, vatCents, type VatDelta, type VatPeriod} from './vat-adjustment';
import {activeVatDeltas} from './vat-data';
import {incomeFiscalAmount, incomeVatAmount} from './cash-register-lines';
import { prisma } from './prisma';
import { isExpenseInvoiceNotReceived, remainingToInvoice } from './expense-invoice';
import {expenseResidualAmount, isExpensePastDue} from './expense-calculations';
import {incomeCreditSummary} from './income-credits';
import {DEFAULT_COMPANY_TIME_ZONE, zonedMidnightUtc, yearMonthInTimeZone} from './company-time';

export function vatAmountFromGross(amount: number, vatRate: number) {
  if (!vatRate) return 0;
  return amount * (vatRate / (100 + vatRate));
}

function fiscalQuarter(month: number) {
  return Math.floor((month - 1) / 3);
}

export function fiscalQuarterMonths(year: number, month: number) {
  const quarter = fiscalQuarter(month);
  const startMonth = quarter * 3 + 1;
  return Array.from({ length: 3 }, (_, index) => ({ year, month: startMonth + index }));
}

export function fiscalQuarterMonthsByIndex(year: number, quarterIndex: number) {
  const startMonth = quarterIndex * 3 + 1;
  return Array.from({ length: 3 }, (_, index) => ({ year, month: startMonth + index }));
}

function periodKey(year: number, month: number) {
  return year * 12 + month;
}

export function completedMonthCountForYear(year: number, now = new Date(), timeZone = DEFAULT_COMPANY_TIME_ZONE) {
  const current = yearMonthInTimeZone(timeZone, now);
  if (year < current.year) return 12;
  if (year > current.year) return 0;
  return Math.max(0, current.month - 1);
}

export function completedReportPeriods(periods: Array<{year: number; month: number}>, now = new Date(), timeZone = DEFAULT_COMPANY_TIME_ZONE) {
  return periods.filter(period => period.month <= completedMonthCountForYear(period.year, now, timeZone));
}

function periodFromKey(key: number) {
  const year = Math.floor((key - 1) / 12);
  return { year, month: key - year * 12 };
}

function periodWhere(periods: Array<{ year: number; month: number }>, workspaceId?: number, companyId?: number) {
  return { ...(workspaceId ? { workspaceId } : {}), ...(companyId ? {companyId} : {}), OR: periods.map(({ year, month }) => ({ year, month })) };
}

function incomePeriodWhere(periods: Array<{ year: number; month: number }>, workspaceId?: number, companyId?: number) {
  return { ...(workspaceId ? { workspaceId } : {}), ...(companyId ? {companyId} : {}), OR: periods.map(({ year, month }) => ({ billingYear: year, billingMonth: month })) };
}

function monthDateRange(year: number, month: number) {
  return {
    gte: new Date(Date.UTC(year, month - 1, 1)),
    lt: new Date(Date.UTC(year, month, 1))
  };
}

function monthInstantRange(year: number, month: number, timeZone: string) {
  const next = new Date(Date.UTC(year, month, 1));
  return {
    gte: zonedMidnightUtc(`${year}-${String(month).padStart(2, '0')}-01`, timeZone),
    lt: zonedMidnightUtc(`${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-01`, timeZone)
  };
}

function incomePeriodWhereIncludingUncredited(periods: Array<{ year: number; month: number }>, workspaceId?: number, companyId?: number) {
  return {
    ...(workspaceId ? { workspaceId } : {}),
    ...(companyId ? {companyId} : {}),
    OR: [
      ...periods.map(({ year, month }) => ({ billingYear: year, billingMonth: month })),
      ...periods.map(({ year, month }) => ({ isCredited: false, dueDate: monthDateRange(year, month) }))
    ]
  };
}

function incomeMatchesPeriod(income: any, year: number, month: number) {
  if (Number(income.billingYear) === year && Number(income.billingMonth) === month) return true;
  if (income.isCredited) return false;
  const dueDate = income.dueDate ? new Date(income.dueDate) : null;
  return Boolean(dueDate && dueDate.getUTCFullYear() === year && dueDate.getUTCMonth() + 1 === month);
}

function periodRecordKey(record: any, kind: 'income' | 'expense') {
  return kind === 'income'
    ? periodKey(Number(record.billingYear), Number(record.billingMonth))
    : periodKey(Number(record.year), Number(record.month));
}

type SummaryOptions = {
  adjustments?: VatDelta[];
  declaredExpensesOnlyForOpenTotals?: boolean;
  fiscalOnly?: boolean;
  fiscalReport?: boolean;
  workspaceId?: number;
  companyId?: number;
  timeZone?: string;
};

export function computeVatBalance(incomes: any[], expenses: any[], periods?: Array<{ year: number; month: number }>, fiscalReport = false) {
  const periodKeys = periods?.length ? periods.map(({ year, month }) => periodKey(year, month)) : [];

  const incomeVatForKey = (key?: number) => incomes.reduce((sum, income) => {
    if (!income.isFiscal) return sum;
    if (key !== undefined) {
      const period = periodFromKey(key);
      if (!incomeMatchesPeriod(income, period.year, period.month)) return sum;
    }
    return sum + incomeVatAmount(income);
  }, 0);

  const expenseVatForKey = (key?: number, kind: 'deductible' | 'settled' = 'deductible') => expenses.reduce((sum, expense) => {
    if (key !== undefined && periodRecordKey(expense, 'expense') !== key) return sum;
    const expenseAmount = Number(expense.amount);
    const paidAmount = Math.min(expenseAmount, (expense.payments ?? []).reduce((partial: number, payment: any) => partial + Number(payment.amount), 0));
    if (expense.expenseType === 'VAT_SETTLEMENT') return kind === 'settled' ? sum + paidAmount : sum;
    if (!expense.isDeclared || kind === 'settled') return sum;
    return sum + vatAmountFromGross(fiscalReport ? expenseAmount : paidAmount, Number(expense.vatRate));
  }, 0);

  const generated = periodKeys.length > 1
    ? periodKeys.reduce((sum, key) => sum + incomeVatForKey(key), 0)
    : incomeVatForKey();
  const deductible = periodKeys.length > 1
    ? periodKeys.reduce((sum, key) => sum + expenseVatForKey(key, 'deductible'), 0)
    : expenseVatForKey(undefined, 'deductible');
  const settled = periodKeys.length > 1
    ? periodKeys.reduce((sum, key) => sum + expenseVatForKey(key, 'settled'), 0)
    : expenseVatForKey(undefined, 'settled');
  return { generated, deductible, settled, paid: deductible + settled, balance: generated - deductible - settled };
}


// A zero correction is still a reconciliation. Keep raw amounts for profit and
// round the VAT liability separately for each quarter, as in the VAT statement.
function reconciledBalance(base: ReturnType<typeof computeVatBalance>, periods: VatPeriod[],
  incomes: any[], expenses: any[], options: SummaryOptions, adjustment: number) {
  const relevant = options.adjustments?.some(delta => periods.some(p =>
    p.year === delta.year && p.month === delta.quarter * 3));
  if (!relevant) return base.balance;

  const quarters = new Map<number, VatPeriod[]>();
  for (const period of periods) {
    const key = period.year * 4 + fiscalQuarter(period.month);
    const group = quarters.get(key) ?? [];
    group.push(period);
    quarters.set(key, group);
  }
  if (quarters.size === 1) return adjustedBalance(base.generated, base.deductible, base.settled, adjustment);

  let cents = vatCents(adjustment);
  for (const group of quarters.values()) {
    const records = periodReportRecords(group, incomes, expenses, options.fiscalReport ? 'fiscal' : 'overall',
      options.timeZone ?? DEFAULT_COMPANY_TIME_ZONE);
    const vat = computeVatBalance(records.incomes, records.expenses, options.fiscalReport ? undefined : group, options.fiscalReport);
    cents += vatCents(vat.generated - vat.deductible) - vatCents(vat.settled);
  }
  return cents / 100;
}

function isExpenseOverdue(expense: any) {
  return expenseResidualAmount(expense) > 0;
}

export function expenseAffectsFiscalProfit(expense: {expenseType?: unknown; isDeclared?: boolean; affectsFiscalProfit?: boolean}) {
  return expense.expenseType !== 'VAT_SETTLEMENT'
    && Boolean(expense.isDeclared || expense.affectsFiscalProfit);
}

export function expenseAffectsFiscalAccounting(expense: {expenseType?: unknown; isDeclared?: boolean; affectsFiscalProfit?: boolean}) {
  return expense.expenseType === 'VAT_SETTLEMENT' || expenseAffectsFiscalProfit(expense);
}

function summarizeRecords(incomes: any[], expenses: any[], periods?: Array<{ year: number; month: number }>, options: SummaryOptions = {}) {
  const incassoTotale = incomes.reduce((sum, income) => sum + (options.fiscalOnly ? incomeFiscalAmount(income) : Number(income.amount)), 0);
  const nonAccreditato = incomes.reduce((sum, income) => sum + incomeCreditSummary(income).residual, 0);
  const incassoFiscale = incomes.reduce((sum, income) => sum + incomeFiscalAmount(income), 0);
  const incassoNonFiscale = incassoTotale - incassoFiscale;

  const costExpenses = options.fiscalReport ? expenses.filter(expenseAffectsFiscalProfit) : expenses;
  const speseTotali = costExpenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const speseInDetrazione = expenses.reduce((sum, expense) => expenseAffectsFiscalProfit(expense) ? sum + Number(expense.amount) : sum, 0);
  const usciteNonFiscali = expenses.reduce((sum, expense) => expense.expenseType !== 'VAT_SETTLEMENT' && !expenseAffectsFiscalProfit(expense) ? sum + Number(expense.amount) : sum, 0);
  const usciteFiscali = speseInDetrazione;
  const openTotalExpenses = options.declaredExpensesOnlyForOpenTotals ? expenses.filter(expenseAffectsFiscalProfit) : expenses;
  const nonSaldato = openTotalExpenses.reduce((sum, expense) => sum + expenseResidualAmount(expense), 0);
  const fattureScadute = openTotalExpenses.reduce((sum, expense) => {
    if (!isExpensePastDue(expense, new Date(), options.timeZone)) return sum;
    return sum + expenseResidualAmount(expense);
  }, 0);
  const fattureScaduteCount = openTotalExpenses.reduce((sum, expense) => isExpensePastDue(expense, new Date(), options.timeZone) ? sum + 1 : sum, 0);

  const vatBalance = computeVatBalance(incomes, expenses, options.fiscalReport ? undefined : periods, options.fiscalReport);
  const ivaGenerataIncassi = vatBalance.generated;
  const imponibileIncassi = incassoFiscale - ivaGenerataIncassi;
  const ivaVersataSpese = vatBalance.paid;
  const ivaDetraibileSpese = vatBalance.deductible;
  const ivaSaldoVersato = vatBalance.settled;
  const rettificaIva = periodAdjustment(periods ?? [], options.adjustments ?? []);
  const debitoIva = reconciledBalance(vatBalance, periods ?? [], incomes, expenses, options, rettificaIva);
  const utileLordo = incassoTotale - speseTotali;
  // Il saldo IVA è già incluso nelle spese; si sottrae soltanto il debito IVA ancora aperto.
  const utileNetto = options.fiscalReport
    ? incassoTotale - speseTotali - ivaGenerataIncassi + ivaDetraibileSpese
    : incassoTotale - speseTotali - vatBalance.balance;
  // Il saldo IVA non è un costo deducibile. Per le spese fiscali si considera il solo imponibile.
  const utileFiscale = imponibileIncassi - (usciteFiscali - ivaDetraibileSpese);
  const fattureNonInviate = incomes.reduce((sum, income) => {
    if (!income.isFiscal) return sum;
    return income.invoiceStatus !== 'EMESSA' ? sum + 1 : sum;
  }, 0);
  const expensesAwaitingInvoice = expenses.filter(isExpenseInvoiceNotReceived);
  const fattureNonRicevute = expensesAwaitingInvoice.length;
  const totaleInAttesaFattura = expensesAwaitingInvoice.reduce((sum, expense) => sum + Math.round(100 * remainingToInvoice(
    Number(expense.amount), expense.invoiceStatus === 'PARZIALE' ? Number(expense.invoicedAmount ?? 0) : 0
  )), 0) / 100;

  return {
    speseTotali,
    incassoTotale,
    nonAccreditato,
    utileLordo,
    debitoIva,
    rettificaIva,
    utileNetto,
    incassoFiscale,
    imponibileIncassi,
    incassoNonFiscale,
    speseInDetrazione,
    usciteFiscali,
    usciteNonFiscali,
    nonSaldato,
    utileFiscale,
    ivaGenerataIncassi,
    ivaVersataSpese,
    ivaDetraibileSpese,
    ivaSaldoVersato,
    fattureNonInviate,
    fattureNonRicevute,
    totaleInAttesaFattura,
    fattureScadute,
    fattureScaduteCount
  };
}

export async function getPeriodSummary(periods: Array<{ year: number; month: number }>, options: SummaryOptions = {}) {
  const expensePeriodFilter = periodWhere(periods, options.workspaceId, options.companyId);
  const incomePeriodFilter = options.fiscalOnly
    ? incomePeriodWhere(periods, options.workspaceId, options.companyId)
    : incomePeriodWhereIncludingUncredited(periods, options.workspaceId, options.companyId);
  const [adjustments, incomes, expenses] = await Promise.all([
    activeVatDeltas(periods, options.workspaceId, options.companyId),
    prisma.income.findMany({
      where: {...incomePeriodFilter, ...(options.fiscalOnly ? {isFiscal: true} : {})},
      include: {credits: true}
    }),
    prisma.expense.findMany({
      where: {
        ...expensePeriodFilter,
        ...(options.fiscalOnly ? {AND: [{OR: [{isDeclared: true}, {affectsFiscalProfit: true}, {expenseType: 'VAT_SETTLEMENT'}]}]} : {})
      },
      include: { payments: { include: { paymentMethod: true }, orderBy: { id: 'asc' } } }
    })
  ]);

  return summarizeRecords(incomes, expenses, periods, {...options, adjustments});
}

export async function getDashboardCashMonthSummary(year: number, month: number, workspaceId?: number, companyId?: number, timeZone = DEFAULT_COMPANY_TIME_ZONE) {
  return getDashboardCashPeriodSummary([{ year, month }], workspaceId, companyId, timeZone);
}

export async function getDashboardCashPeriodSummary(periods: Array<{ year: number; month: number }>, workspaceId?: number, companyId?: number, timeZone = DEFAULT_COMPANY_TIME_ZONE) {
  const orderedPeriods = [...periods].sort((a, b) => periodKey(a.year, a.month) - periodKey(b.year, b.month));
  const first = orderedPeriods[0];
  const last = orderedPeriods[orderedPeriods.length - 1];
  if (!first || !last) return summarizeRecords([], []);

  const from = new Date(Date.UTC(first.year, first.month - 1, 1));
  const to = new Date(Date.UTC(last.year, last.month, 1));
  const instantFrom = monthInstantRange(first.year, first.month, timeZone).gte;
  const instantTo = monthInstantRange(last.year, last.month, timeZone).lt;

  const [incomes, expenses] = await Promise.all([
    prisma.income.findMany({
      where: { ...(workspaceId ? { workspaceId } : {}), ...(companyId ? {companyId} : {}), credits: {some: {creditDate: {gte: instantFrom, lt: instantTo}}} },
      include: {credits: {where: {creditDate: {gte: instantFrom, lt: instantTo}}}}
    }),
    prisma.expense.findMany({
      where: {
        ...(workspaceId ? {workspaceId} : {}), ...(companyId ? {companyId} : {}),
        OR: [{payments: {some: {paymentDate: {gte: from, lt: to}}}}, {receivedDate: {gte: from, lt: to}}]
      },
      include: {payments: {include: {paymentMethod: true}, orderBy: {id: 'asc'}}}
    })
  ]);

  const cashIncomes = incomes.map(income => {
    const amount = income.credits.reduce((sum, credit) => sum + Number(credit.amount), 0);
    const ratio = Number(income.amount) > 0 ? amount / Number(income.amount) : 0;
    return {...income, amount, isCredited: true,
      proformaVat: income.proformaVat == null ? null : Number(income.proformaVat) * ratio,
      receiptFiscalAmount: incomeFiscalAmount(income) * ratio,
      receiptVatAmount: incomeVatAmount(income) * ratio};
  });
  const cashExpenses = expenses.flatMap(expense => {
    // Payment dates are civil dates stored at UTC midnight; credits are company-time instants.
    const payments = expense.payments.filter(payment => payment.paymentDate >= from && payment.paymentDate < to);
    const amount = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    return amount > 0 ? [{...expense, amount, payments}] : [];
  });
  const totals = summarizeRecords(cashIncomes, cashExpenses);
  // Outstanding indicators remain document balances, separate from the actual cash movements.
  const orderedExpenses = expenses.filter(expense => expense.receivedDate && expense.receivedDate >= from && expense.receivedDate < to);
  const outstanding = summarizeRecords([], orderedExpenses, undefined, {timeZone});
  return {...totals, nonSaldato: outstanding.nonSaldato,
    fattureScadute: outstanding.fattureScadute, fattureScaduteCount: outstanding.fattureScaduteCount};
}

export async function getAccountingDashboardReport(
  reportYear: number,
  now = new Date(),
  selectedMonth?: { year: number; month: number },
  selectedQuarter?: { year: number; quarterIndex: number },
  annualYear = reportYear,
  workspaceId?: number,
  companyId?: number,
  timeZone = DEFAULT_COMPANY_TIME_ZONE
) {
  const currentPeriod = yearMonthInTimeZone(timeZone, now);
  const currentYear = currentPeriod.year;
  const currentMonth = currentPeriod.month;
  const annualCompletedThroughMonth = completedMonthCountForYear(annualYear, now, timeZone);
  const reportCompletedThroughMonth = completedMonthCountForYear(reportYear, now, timeZone);
  const fiscalMonthPeriods = [selectedMonth ?? { year: currentYear, month: currentMonth }];
  const fiscalQuarterPeriods = selectedQuarter
    ? fiscalQuarterMonthsByIndex(selectedQuarter.year, selectedQuarter.quarterIndex)
    : fiscalQuarterMonths(currentYear, currentMonth);

  const reportYears = Array.from(new Set([reportYear, annualYear, fiscalMonthPeriods[0].year, fiscalQuarterPeriods[0]?.year ?? reportYear]));

  const reportPeriods = reportYears.flatMap(year => Array.from({ length: 12 }, (_, index) => ({ year, month: index + 1 })));

  const [adjustments, currentFiscalMonth, currentFiscalQuarter, yearIncomes, yearExpenses] = await Promise.all([
    activeVatDeltas(reportPeriods, workspaceId, companyId),
    getPeriodSummary(fiscalMonthPeriods, { declaredExpensesOnlyForOpenTotals: true, workspaceId, companyId, timeZone }),
    getPeriodSummary(fiscalQuarterPeriods, { declaredExpensesOnlyForOpenTotals: true, workspaceId, companyId, timeZone }),
    prisma.income.findMany({ where: incomePeriodWhereIncludingUncredited(reportPeriods, workspaceId, companyId), include: { salesChannelRef: true, customer: true, paymentMethodRef: true, creditBank: true, credits: true } }),
    prisma.expense.findMany({ where: { ...(workspaceId ? { workspaceId } : {}), ...(companyId ? {companyId} : {}), year: { in: reportYears } }, include: { payments: { include: { paymentMethod: true }, orderBy: { id: 'asc' } }, category: true } })
  ]);

  const months = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const monthKey = periodKey(reportYear, month);
    const incomes = yearIncomes.filter(income => incomeMatchesPeriod(income, reportYear, month));
    const expenses = yearExpenses.filter(expense => periodKey(expense.year, expense.month) === monthKey);
    return { year: reportYear, month, totals: summarizeRecords(incomes, expenses, [{ year: reportYear, month }], {timeZone, adjustments}) };
  });

  const annualCompletedPeriods = Array.from({ length: annualCompletedThroughMonth }, (_, index) => ({ year: annualYear, month: index + 1 }));
  const yearlyIncomes = yearIncomes.filter(income => annualCompletedPeriods.some(period => incomeMatchesPeriod(income, period.year, period.month)));
  const yearlyExpenses = yearExpenses.filter(expense => expense.year === annualYear && expense.month <= annualCompletedThroughMonth);
  const totals = summarizeRecords(yearlyIncomes, yearlyExpenses, annualCompletedPeriods, {timeZone, adjustments});

  const reportYearExpenses = yearExpenses.filter(expense => expense.year === reportYear && expense.month <= reportCompletedThroughMonth);
  const categoryTotalsMap = new Map<string, { name: string; code: string; total: number }>();
  for (const expense of reportYearExpenses) {
    const name = expense.category?.name ?? 'Senza categoria';
    const code = expense.category?.code ?? 'ND';
    const key = `${code}-${name}`;
    const current = categoryTotalsMap.get(key) ?? { name, code, total: 0 };
    current.total += Number(expense.amount);
    categoryTotalsMap.set(key, current);
  }
  const expensesByCategory = Array.from(categoryTotalsMap.values()).sort((a, b) => b.total - a.total);

  const incomesBySalesChannelMap = new Map<string, { name: string; code: string; total: number }>();
  for (const income of yearlyIncomes) {
    const salesChannel = income.salesChannelRef.name;
    const name = salesChannel;
    const code = income.salesChannelRef.code;
    const key = `${code}-${name}`;
    const current = incomesBySalesChannelMap.get(key) ?? { name, code, total: 0 };
    current.total += Number(income.amount);
    incomesBySalesChannelMap.set(key, current);
  }
  const incomesBySalesChannel = Array.from(incomesBySalesChannelMap.values()).sort((a, b) => b.total - a.total);

  const incomesByFiscalStatusMap = new Map<string, { name: string; code: string; total: number }>();
  for (const income of yearlyIncomes) {
    for (const [name, code, amount] of [['Dichiarato', 'FISC', incomeFiscalAmount(income)], ['Non dichiarato', 'NFISC', Number(income.amount) - incomeFiscalAmount(income)]] as const) {
      if (!amount) continue;
      const key = `${code}-${name}`;
      const current = incomesByFiscalStatusMap.get(key) ?? {name, code, total: 0};
      current.total += amount;
      incomesByFiscalStatusMap.set(key, current);
    }
  }
  const incomesByFiscalStatus = Array.from(incomesByFiscalStatusMap.values()).sort((a, b) => b.total - a.total);

  return {
    year: reportYear,
    annualYear,
    annualCompletedThroughMonth,
    reportCompletedThroughMonth,
    currentFiscalMonth: { periods: fiscalMonthPeriods, totals: currentFiscalMonth },
    currentFiscalQuarter: { periods: fiscalQuarterPeriods, totals: currentFiscalQuarter },
    months,
    totals,
    expensesByCategory,
    incomesBySalesChannel,
    incomesByFiscalStatus
  };
}

export async function getPeriodReport(periods: Array<{year: number; month: number}>, workspaceId?: number, mode: 'fiscal' | 'overall' = 'fiscal', companyId?: number, timeZone = DEFAULT_COMPANY_TIME_ZONE, emptyPeriod?: {year: number; month: number}, includeEmployeeNames = false) {
  if (!periods.length) return buildPeriodReport([], [], [], mode, timeZone, emptyPeriod);
  const [adjustments, expenses, incomes] = await Promise.all([
    activeVatDeltas(periods, workspaceId, companyId),
    prisma.expense.findMany({
      where: mode === 'fiscal'
        ? {...periodWhere(periods, workspaceId, companyId), AND: [{OR: [{isDeclared: true}, {affectsFiscalProfit: true}, {expenseType: 'VAT_SETTLEMENT'}]}]}
        : periodWhere(periods, workspaceId, companyId),
      include: { category: true, company: true, supplier: true, employee: includeEmployeeNames && {select: {firstName: true, lastName: true}}, payments: { include: { bank: true, paymentMethod: true }, orderBy: { id: 'asc' } } },
      orderBy: [{ receivedDate: 'asc' }, { id: 'asc' }]
    }),
    prisma.income.findMany({
      where: mode === 'fiscal'
        ? {...incomePeriodWhere(periods, workspaceId, companyId), isFiscal: true}
        : incomePeriodWhereIncludingUncredited(periods, workspaceId, companyId),
      include: {
        salesChannelRef: true, paymentMethodRef: true, creditBank: true, customer: true,
        credits: true
      }
    })
  ]);

  return buildPeriodReport(periods, incomes, expenses, mode, timeZone, emptyPeriod, adjustments);
}

// Gli accrediti sono istanti nel fuso aziendale; le date ordine delle spese sono date civili UTC.
function periodReportRecords(periods: Array<{year: number; month: number}>, incomes: any[], expenses: any[], mode: 'fiscal' | 'overall', timeZone: string) {
  const matchesBillingPeriod = (year: number, month: number) => periods.some(period => period.year === year && period.month === month);
  if (mode === 'fiscal') {
    return {
      incomes: incomes.filter(income => income.isFiscal && matchesBillingPeriod(Number(income.billingYear), Number(income.billingMonth))),
      expenses: expenses.filter(expense => expenseAffectsFiscalAccounting(expense) && matchesBillingPeriod(Number(expense.year), Number(expense.month))),
    };
  }
  return {
    incomes: incomes.filter(income => periods.some(period => incomeMatchesPeriod(income, period.year, period.month))),
    expenses: expenses.filter(expense => matchesBillingPeriod(Number(expense.year), Number(expense.month))),
  };
}

export type ReportMovement = {
  key: string;
  recordId: number;
  date: Date | null;
  party: string;
  description: string;
  amount: number;
  fiscal: boolean;
};

function reportMovements(records: any[], kind: 'income' | 'expense', mode: 'fiscal' | 'overall'): ReportMovement[] {
  return records.flatMap(record => {
    const common = {
      recordId: record.id,
      party: kind === 'income' ? record.customer?.businessName ?? '—' : record.supplier?.businessName ?? record.merchant ?? '—',
      description: record.description ?? '',
      fiscal: kind === 'income' ? record.isFiscal : expenseAffectsFiscalProfit(record),
    };
    if (mode === 'fiscal') return [{...common, key: String(record.id), date: new Date(Date.UTC(kind === 'income' ? record.billingYear : record.year, (kind === 'income' ? record.billingMonth : record.month) - 1, 1)), amount: kind === 'income' ? incomeFiscalAmount(record) : Number(record.amount)}];
    return [{...common, key: String(record.id), date: new Date(Date.UTC(kind === 'income' ? record.billingYear : record.year, (kind === 'income' ? record.billingMonth : record.month) - 1, 1)), amount: Number(record.amount)}];
  }).sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0) || a.recordId - b.recordId);
}

export function buildPeriodReport(periods: Array<{year: number; month: number}>, incomes: any[], expenses: any[], mode: 'fiscal' | 'overall', timeZone = DEFAULT_COMPANY_TIME_ZONE, emptyPeriod?: {year: number; month: number}, adjustments: VatDelta[] = []) {
  const firstPeriod = periods[0] ?? emptyPeriod;
  if (!firstPeriod) throw new Error('At least one report period is required.');
  const records = periodReportRecords(periods, incomes, expenses, mode, timeZone);
  const options = {timeZone, adjustments, fiscalReport: mode === 'fiscal', fiscalOnly: mode === 'fiscal'};
  const summary = summarizeRecords(records.incomes, records.expenses, periods, options);
  const monthlyBreakdown = periods.map(period => {
    const monthRecords = periodReportRecords([period], incomes, expenses, mode, timeZone);
    return {...period, totals: summarizeRecords(monthRecords.incomes, monthRecords.expenses, [period], options)};
  });
  const costExpenses = mode === 'fiscal' ? records.expenses.filter(expenseAffectsFiscalProfit) : records.expenses;
  return {
    year: firstPeriod.year,
    month: firstPeriod.month,
    periods,
    monthlyBreakdown,
    mode,
    expenses: costExpenses,
    incomes: records.incomes,
    expenseMovements: reportMovements(costExpenses, 'expense', mode),
    incomeMovements: reportMovements(records.incomes, 'income', mode),
    summary,
    revenues: [],
    totals: {
      totalExpenses: summary.speseTotali,
      totalVatOnExpenses: summary.ivaDetraibileSpese,
      totalRevenue: summary.incassoTotale,
      vatToPay: summary.ivaGenerataIncassi,
      paidVat: summary.ivaSaldoVersato,
      remainingVat: summary.debitoIva,
      taxableIncome: summary.imponibileIncassi,
      declaredProfit: summary.utileFiscale,
      grossProfit: summary.utileLordo,
      fixed: 0,
      estimatedNetProfit: summary.utileNetto
    }
  };
}

export async function getMonthlyReport(year: number, month: number, workspaceId?: number, mode: 'fiscal' | 'overall' = 'fiscal', companyId?: number, timeZone = DEFAULT_COMPANY_TIME_ZONE) {
  return getPeriodReport([{year, month}], workspaceId, mode, companyId, timeZone);
}

export async function getYearReport(year: number, workspaceId?: number, companyId?: number, timeZone = DEFAULT_COMPANY_TIME_ZONE) {
  const months = await Promise.all(Array.from({ length: 12 }, (_, i) => getMonthlyReport(year, i + 1, workspaceId, 'fiscal', companyId, timeZone)));
  const totals = months.reduce((acc, m) => {
    for (const [k, v] of Object.entries(m.totals)) acc[k] = (acc[k] ?? 0) + Number(v);
    return acc;
  }, {} as Record<string, number>);
  return { year, months, totals };
}
