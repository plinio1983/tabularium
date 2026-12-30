import {incomeFiscalAmount} from './cash-register-lines';
import type {getPeriodReport} from './reports';
import {aggregateIncomeChannelTrend} from './income-channel-trend';
import {aggregateExpenseCategoryTrend} from './expense-category-trend';
import {buildDailyReceiptTrendRange, buildMonthlyReceiptTrend, trimReceiptTrendAfterLastMovement, type ReceiptTrendAggregate, type DailyReceiptTrend} from './cash-register-trend';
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

type ChannelTotal = {id: number; count: number; total: number};
export type ReportReceiptPoint = DailyReceiptTrend & {channels: ChannelTotal[]};

export function buildReportReceiptTrend(report: PeriodAnalysisReport, timeZone: string, monthly: boolean): ReportReceiptPoint[] {
  const first = report.periods[0], last = report.periods.at(-1);
  if (!first || !last) return [];
  const aggregates = new Map<string, ReceiptTrendAggregate & {channels: Map<number, ChannelTotal>}>();
  const fiscal = report.mode === 'fiscal';
  for (const income of report.incomes) {
    if (income.incomeType !== 'CASH_REGISTER' || !income.creditDate) continue;
    const creditDay = dateInputInTimeZone(timeZone, new Date(income.creditDate));
    const billingMonth = `${income.billingYear}-${String(income.billingMonth).padStart(2, '0')}`;
    // Keep out-of-month credits in the fiscal period used by the report.
    const day = fiscal && creditDay.slice(0, 7) !== billingMonth ? `${billingMonth}-01` : creditDay;
    const key = monthly ? `${report.year}-${day.slice(5, 7)}-01` : day;
    const point = aggregates.get(key) ?? {day: key, count: 0, total: 0, channels: new Map<number, ChannelTotal>()};
    const id = income.salesChannelId;
    const channel = point.channels.get(id) ?? {id, count: 0, total: 0};
    const amount = fiscal ? incomeFiscalAmount(income) : Number(income.amount);
    point.count++;
    point.total += amount;
    channel.count++;
    channel.total += amount;
    point.channels.set(id, channel);
    aggregates.set(key, point);
  }
  const points = [...aggregates.values()];
  const trend = trimReceiptTrendAfterLastMovement(monthly
    ? buildMonthlyReceiptTrend(report.year, points).slice(first.month - 1, last.month)
    : buildDailyReceiptTrendRange(
      `${first.year}-${String(first.month).padStart(2, '0')}-01`,
      new Date(Date.UTC(last.year, last.month, 0)).toISOString().slice(0, 10), points));
  return trend.map(point => ({
    ...point, channels: Array.from(aggregates.get(point.day)?.channels.values() ?? [])
  }));
}

export function filterReportReceiptTrend(points: ReportReceiptPoint[], selected: ReadonlySet<number> | null): DailyReceiptTrend[] {
  if (selected === null) return points;
  return trimReceiptTrendAfterLastMovement(points.map(({day, channels}) => {
    let count = 0, total = 0;
    for (const channel of channels) {
      if (!selected.has(channel.id)) continue;
      count += channel.count;
      total += channel.total;
    }
    return {day, count, total, average: count ? total / count : 0};
  }));
}
