import {incomeFiscalAmount} from './cash-register-lines';
import type {getPeriodReport} from './reports';
import {aggregateIncomeChannelTrend} from './income-channel-trend';
import {aggregateExpenseCategoryTrend} from './expense-category-trend';
import {buildDailyReceiptTrendRange, buildMonthlyReceiptTrend, trimReceiptTrendAfterLastMovement, type ReceiptTrendAggregate} from './cash-register-trend';
import {dateInputInTimeZone, zonedMidnightUtc} from './company-time';

export type PeriodAnalysisReport = Awaited<ReturnType<typeof getPeriodReport>>;
export type ReportChartPeriod = {type: 'quarter' | 'year'; quarter: number; mode: 'overall' | 'fiscal'; returnTo: string; months?: number[]};

/** Derive charts from the same scoped records and amounts as the report totals. */
export function buildReportAnalysis(report: PeriodAnalysisReport, timeZone: string) {
  const billingDate = (year: number, month: number) => zonedMidnightUtc(`${year}-${String(month).padStart(2, '0')}-01`, timeZone);
  const incomeRecords = report.incomes.flatMap(income => {
    const channel = {salesChannelId: income.salesChannelId, salesChannelRef: income.salesChannelRef};
    return [{...channel, amount: report.mode === 'fiscal' ? incomeFiscalAmount(income) : income.amount, creditDate: billingDate(income.billingYear, income.billingMonth)}];
  });
  const expenseRecords = report.expenses.flatMap(expense => {
    const category = {categoryId: expense.categoryId, category: expense.category, expenseType: expense.expenseType};
    return [{...category, amount: expense.amount, receivedDate: billingDate(expense.year, expense.month)}];
  });
  const incomeTrend = aggregateIncomeChannelTrend(incomeRecords, report.year, timeZone);
  const expenseTrend = aggregateExpenseCategoryTrend(expenseRecords, report.year, timeZone);
  return {incomeTrend, expenseTrend, composition: expenseTrend.channels.map(category => ({name: category.name, code: String(category.id), total: category.total}))};
}

export function reportChartMonthHref(from: string, period: ReportChartPeriod) {
  const [year, month] = from.split('-').map(Number);
  return `/months/${year}/${month}?mode=${period.mode}&returnTo=${encodeURIComponent(period.returnTo)}`;
}

export function buildReportReceiptTrend(report: PeriodAnalysisReport, timeZone: string, annual: boolean) {
  const first = report.periods[0], last = report.periods.at(-1);
  if (!first || !last) return [];
  const aggregates = new Map<string, ReceiptTrendAggregate>();
  const fiscal = report.mode === 'fiscal';
  for (const income of report.incomes) {
    if (income.incomeType !== 'CASH_REGISTER' || !income.creditDate) continue;
    const creditDay = dateInputInTimeZone(timeZone, new Date(income.creditDate));
    const billingMonth = `${income.billingYear}-${String(income.billingMonth).padStart(2, '0')}`;
    // Keep out-of-month credits in the fiscal period used by the report.
    const day = fiscal && creditDay.slice(0, 7) !== billingMonth ? `${billingMonth}-01` : creditDay;
    const point = aggregates.get(day) ?? {day, count: 0, total: 0};
    point.count++;
    point.total += fiscal ? incomeFiscalAmount(income) : Number(income.amount);
    aggregates.set(day, point);
  }
  const points = [...aggregates.values()];
  return trimReceiptTrendAfterLastMovement(annual
    ? buildMonthlyReceiptTrend(report.year, points)
    : buildDailyReceiptTrendRange(
      `${first.year}-${String(first.month).padStart(2, '0')}-01`,
      new Date(Date.UTC(last.year, last.month, 0)).toISOString().slice(0, 10), points));
}
