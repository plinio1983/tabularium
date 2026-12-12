import {incomeFiscalAmount} from './cash-register-lines';
import type {getPeriodReport} from './reports';
import {aggregateIncomeChannelTrend} from './income-channel-trend';
import {aggregateExpenseCategoryTrend} from './expense-category-trend';
import {zonedMidnightUtc} from './company-time';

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
