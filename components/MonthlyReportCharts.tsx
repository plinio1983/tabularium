import {getTranslations} from 'next-intl/server';
import {ReportChannelProvider} from './ReportChannelFilter';
import {buildReportAnalysis, type PeriodAnalysisReport} from '@/lib/report-analysis';
import {getPeriodReport, completedReportPeriods} from '@/lib/reports';
import {expenseChartColors} from '@/lib/expense-chart-colors';
import MonthlyReportBars from './MonthlyReportBars';
import type {ReactNode} from 'react';

export default async function MonthlyReportCharts({report, timeZone, workspaceId, companyId, receiptChart}: {report: PeriodAnalysisReport; timeZone: string; workspaceId: number; companyId: number; receiptChart?: ReactNode}) {
  const t = await getTranslations('analytics');
  const charts = buildReportAnalysis(report, timeZone);
  const annualPeriods = completedReportPeriods(Array.from({length: 12}, (_, index) => ({year: report.year, month: index + 1})), new Date(), timeZone);
  const annualReport = await getPeriodReport(annualPeriods, workspaceId, report.mode, companyId, timeZone, {year: report.year, month: 1});
  const annualCategories = buildReportAnalysis(annualReport, timeZone).expenseTrend.channels;
  const categoryColors = Object.fromEntries(annualCategories.map((category, index) => [category.id, expenseChartColors[index % expenseChartColors.length]]));
  charts.expenseTrend.channels.forEach((category, index) => {
    categoryColors[category.id] ??= expenseChartColors[(annualCategories.length + index) % expenseChartColors.length];
  });
  const categoryLabels = Object.fromEntries(report.expenses.flatMap(expense => expense.categoryId && expense.category?.code ? [[expense.categoryId, expense.category.code]] : []));
  return <div className="grid period-report-analysis" aria-label={t('monthlyAnalysis')}>
    <ReportChannelProvider key={`income-${report.year}-${report.month}-${report.mode}`} channels={charts.incomeTrend.channels}>
      <MonthlyReportBars kind="income" data={charts.incomeTrend.channels}/>
      {receiptChart}
    </ReportChannelProvider>
    <MonthlyReportBars key={`expense-${report.year}-${report.month}-${report.mode}`} kind="expense" data={charts.expenseTrend.channels} labels={categoryLabels} colorMap={categoryColors}/>
  </div>;
}
