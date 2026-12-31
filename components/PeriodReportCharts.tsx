import {useTranslations} from 'next-intl';
import {ReportChannelProvider} from './ReportChannelFilter';
import IncomeSalesChannelTrendChart from './IncomeSalesChannelTrendChart';
import type {ReactNode} from 'react';
import ExpenseCategoryTrendChart from './ExpenseCategoryTrendChart';
import {ExpenseCompositionChart, FiscalNonFiscalOverview, MonthlyProfitComparisonChart} from './ReportAnalysisCharts';
import {buildReportAnalysis, type PeriodAnalysisReport, type ReportChartPeriod} from '@/lib/report-analysis';

export default function PeriodReportCharts({report, timeZone, period, receiptChart}: {report: PeriodAnalysisReport; timeZone: string; period: ReportChartPeriod; receiptChart?: ReactNode}) {
  const t = useTranslations('analytics');
  const charts = buildReportAnalysis(report, timeZone);
  const monthsKey = report.periods.map(item => `${item.year}-${item.month}`).join(',');
  return <div className="grid period-report-analysis" aria-label={t('periodAnalysis')}>
    <ExpenseCompositionChart data={charts.composition} total={report.totals.totalExpenses} incomeTotal={report.totals.totalRevenue}/>
    {report.mode === 'overall' ? <FiscalNonFiscalOverview totals={report.summary} year={report.year} periods={report.periods} periodType={period.type}/> : null}
    <ReportChannelProvider key={`income-${report.year}-${period.type}-${period.quarter}-${period.mode}-${monthsKey}`} channels={charts.incomeTrend.channels}>
      <IncomeSalesChannelTrendChart initialData={charts.incomeTrend} availableYears={[report.year]} reportPeriod={{...period, months: report.periods.map(item => item.month)}}/>
      {receiptChart}
    </ReportChannelProvider>
    <ExpenseCategoryTrendChart key={`expense-${report.year}-${period.type}-${period.quarter}-${period.mode}-${monthsKey}`} data={charts.expenseTrend} reportPeriod={{...period, months: report.periods.map(item => item.month)}}/>
    <MonthlyProfitComparisonChart key={`${period.mode}-${monthsKey}`} months={report.monthlyBreakdown} year={report.year} mode={report.mode} returnTo={period.returnTo}/>
  </div>;
}
