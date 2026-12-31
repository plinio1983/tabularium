import {useLocale, useTranslations} from 'next-intl';
import ExpandableChart, {ChartLabel} from './ExpandableChart';
import Link from 'next/link';
import {moneyTone, monthName} from '@/lib/money';
import type {getPeriodReport} from '@/lib/reports';
type DashboardMonth = Awaited<ReturnType<typeof getPeriodReport>>['monthlyBreakdown'][number];

function chartEuro(value: number | string | null | undefined, locale = 'it-IT') {
    const n = Number(value ?? 0);
    return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(n);
}

const dashboardChartColors = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0f766e', '#db2777', '#64748b'];

function capitalizedMonthName(month: number, locale = 'it-IT') {
    const name = monthName(month, locale);
    return name ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : name;
}

function monthValue(year: number, month: number) { return `${year}-${String(month).padStart(2, '0')}`; }

function periodRangeQuery(periods: Array<{ year: number; month: number }>) {
    if (!periods.length) return '';
    const first = periods[0];
    const last = periods[periods.length - 1];
    return new URLSearchParams({
        billingPeriodFrom: monthValue(first.year, first.month),
        billingPeriodTo: monthValue(last.year, last.month)
    }).toString();
}

function periodLink(path: '/expenses' | '/incomes', periods: Array<{
    year: number;
    month: number
}>, extra?: Record<string, string>) {
    const query = new URLSearchParams(periodRangeQuery(periods));
    Object.entries(extra ?? {}).forEach(([key, value]) => query.set(key, value));
    const qs = query.toString();
    return `${path}${qs ? `?${qs}` : ''}`;
}

export function groupedChartData(data: Array<{ name: string; code: string; total: number }>, limit = 6, otherLabel = 'Altre voci') {
    if (data.length <= limit) return data;
    const visible = data.slice(0, limit - 1);
    const remainder = data.slice(limit - 1).reduce((sum, item) => sum + item.total, 0);
    return [...visible, {name: otherLabel, code: 'ALTRO', total: remainder}];
}

export function ExpenseCompositionChart({data, total, incomeTotal}: {
    data: Array<{ name: string; code: string; total: number }>;
    total: number;
    incomeTotal: number;
}) {
    const t = useTranslations('analytics');
    const locale = useLocale();
    const groupedData = groupedChartData(data, 6, t('otherItems'));
    const totalImpact = incomeTotal ? total / incomeTotal * 100 : 0;
    const totalImpactTone = totalImpact > 100 ? 'is-critical' : totalImpact > 75 ? 'is-warning' : 'is-ok';
    const overview = <>
        <div className="card-heading-row">
            <div>
                <h2>{t('expenseBreakdownAndImpact')}</h2>
                <p className="muted">{t('shareOfExpensesAndIncomeBy')}</p>
            </div>
        </div>
        <div className={`dashboard-expense-impact-total ${totalImpactTone}`}>
            <div className="dashboard-expense-impact-value">
                <span>{t('totalExpensesAsAShareOf')}</span>
                <strong>{totalImpact.toFixed(1)}%</strong>
            </div>
            <div className="dashboard-expense-impact-amounts">
                <div><span>{t('totalExpenses')}</span><strong>{chartEuro(total, locale)}</strong></div>
                <div><span>{t('incomeTotal')}</span><strong>{chartEuro(incomeTotal, locale)}</strong></div>
            </div>
            <div className="dashboard-expense-impact-track" aria-label={t('expensesAccountForOfIncome', {v0: totalImpact.toFixed(1)})}>
                <i style={{width: `${Math.min(Math.max(totalImpact, 0), 100)}%`}}/>
            </div>
            <p>{t('forEvery100OfIncome')} <strong>{chartEuro(totalImpact, locale)}</strong> {t('goesTowardsExpenses')}</p>
        </div>
    </>;
    const list = <div className="dashboard-composition-list">
                {groupedData.map((item, index) => {
                    const percentage = total ? item.total / total * 100 : 0;
                    const incomeImpact = incomeTotal ? item.total / incomeTotal * 100 : 0;
                    return <div className="dashboard-composition-row" key={`${item.code}-${item.name}`}>
                        <div className="dashboard-composition-label">
                            <span className="composition-pie-dot" style={{background: dashboardChartColors[index % dashboardChartColors.length]}}/>
                            <strong>{item.name}</strong>
                        </div>
                        <div className="dashboard-composition-bar-wrap">
                            <i style={{
                                width: `${Math.min(Math.max(percentage, 0), 100)}%`,
                                background: dashboardChartColors[index % dashboardChartColors.length]
                            }}/>
                        </div>
                        <div className="dashboard-composition-values">
                            <strong className={moneyTone(item.total)}>{chartEuro(item.total, locale)}</strong>
                            <span><small>{t('shareOfExpenses')}</small><strong>{percentage.toFixed(1)}%</strong></span>
                            <span><small>{t('impactOnIncome')}</small><strong>{incomeImpact.toFixed(1)}%</strong></span>
                        </div>
                    </div>;
                })}
            </div>;
    const empty = <p className="muted">{t('noExpensesForTheSelectedPeriod')}</p>;
    return <ExpandableChart chart="composition" className="card dashboard-composition-card" aria-label={t('expenseBreakdownAndImpact')}
        presentation={<>{overview}{groupedData.length ? list : empty}</>}>
        {overview}
        {groupedData.length ? <details className="dashboard-composition-details">
            <summary>{t('expensesByCategory')}</summary>
            {list}
        </details> : empty}
    </ExpandableChart>;
}

export function FiscalNonFiscalOverview({totals, year, periods, periodType}: {
    totals: Awaited<ReturnType<typeof getPeriodReport>>['summary'];
    year: number;
    periods: Array<{ year: number; month: number }>;
    periodType: 'quarter' | 'year';
}) {
    const t = useTranslations('analytics');
    const locale = useLocale();
    const incomeTotal = totals.incassoTotale;
    const expenseTotal = totals.speseTotali;
    const fiscalIncome = totals.incassoFiscale;
    const nonFiscalIncome = totals.incassoNonFiscale;
    const fiscalExpenses = totals.usciteFiscali;
    const nonFiscalExpenses = totals.usciteNonFiscali;
    const otherExpenses = Math.max(expenseTotal - fiscalExpenses - nonFiscalExpenses, 0);
    const percentage = (value: number, total: number) => total ? value / total * 100 : 0;
    const fiscalIncomePercentage = percentage(fiscalIncome, incomeTotal);
    const nonFiscalIncomePercentage = percentage(nonFiscalIncome, incomeTotal);
    const fiscalExpensePercentage = percentage(fiscalExpenses, expenseTotal);
    const nonFiscalExpensePercentage = percentage(nonFiscalExpenses, expenseTotal);
    const otherExpensePercentage = percentage(otherExpenses, expenseTotal);
    const fiscalBalance = fiscalIncome - fiscalExpenses;
    const nonFiscalBalance = nonFiscalIncome - nonFiscalExpenses;
    const nonFiscalTone = (value: number) => value > 25 ? 'is-critical' : value > 10 ? 'is-warning' : '';
    const cards = [
        {
            label: t('taxableSales'),
            value: fiscalIncome,
            percentage: fiscalIncomePercentage,
            percentageOf: t('shareIncomeSuffix'),
            className: 'is-fiscal-income',
            href: periodLink('/incomes', periods, {fiscal: 'yes'})
        },
        {
            label: t('nonTaxableIncome'),
            value: nonFiscalIncome,
            percentage: nonFiscalIncomePercentage,
            percentageOf: t('shareIncomeSuffix'),
            className: `is-non-fiscal-income ${nonFiscalTone(nonFiscalIncomePercentage)}`,
            href: periodLink('/incomes', periods, {fiscal: 'no'})
        },
        {
            label: t('taxRelatedExpenses'),
            value: fiscalExpenses,
            percentage: fiscalExpensePercentage,
            percentageOf: t('ofExpenses'),
            className: 'is-fiscal-expense',
            href: periodLink('/expenses', periods, {declared: 'yes'})
        },
        {
            label: t('nonTaxExpenses'),
            value: nonFiscalExpenses,
            percentage: nonFiscalExpensePercentage,
            percentageOf: t('ofExpenses'),
            className: `is-non-fiscal-expense ${nonFiscalTone(nonFiscalExpensePercentage)}`,
            href: periodLink('/expenses', periods, {declared: 'no'})
        }
    ];

    function breakdown(item: typeof cards[number], label: string, expanded: boolean) {
        return <span className={item.className}>
            {label} {expanded && <Link href={item.href} aria-label={item.label + " " + chartEuro(item.value, locale)}>{chartEuro(item.value, locale)}</Link>}
            <strong>{item.percentage.toFixed(1)}%</strong>
        </span>;
    }

    const comparison = (expanded: boolean) => <>
        <div className="fiscal-overview-comparison">
            <div className="fiscal-overview-comparison-row">
                <div className="fiscal-overview-comparison-heading">
                    <strong>{t('incomePlural')}</strong>
                    <span>{t('total')} {chartEuro(incomeTotal, locale)}</span>
                </div>
                <div className="fiscal-overview-stacked-bar" aria-label={t('incomeTaxableNonTaxable', {v0: fiscalIncomePercentage.toFixed(1), v1: nonFiscalIncomePercentage.toFixed(1)})}>
                    <i className="is-fiscal-income" style={{width: `${Math.min(Math.max(fiscalIncomePercentage, 0), 100)}%`}}/>
                    <i className="is-non-fiscal-income" style={{width: `${Math.min(Math.max(nonFiscalIncomePercentage, 0), 100)}%`}}/>
                </div>
                <div className="fiscal-overview-bar-labels">
                    {breakdown(cards[0], t('taxRelated'), expanded)}
                    {breakdown(cards[1], t('nonTax'), expanded)}
                </div>
            </div>
            <div className="fiscal-overview-comparison-row">
                <div className="fiscal-overview-comparison-heading">
                    <strong>{t('expenses')}</strong>
                    <span>{t('total')} {chartEuro(expenseTotal, locale)}</span>
                </div>
                <div className="fiscal-overview-stacked-bar" aria-label={t('expensesTaxRelatedNonTax', {v0: fiscalExpensePercentage.toFixed(1), v1: nonFiscalExpensePercentage.toFixed(1)})}>
                    <i className="is-fiscal-expense" style={{width: `${Math.min(Math.max(fiscalExpensePercentage, 0), 100)}%`}}/>
                    <i className="is-non-fiscal-expense" style={{width: `${Math.min(Math.max(nonFiscalExpensePercentage, 0), 100)}%`}}/>
                    {otherExpenses ?
                        <i className="is-other-expense" style={{width: `${Math.min(Math.max(otherExpensePercentage, 0), 100)}%`}}/> : null}
                </div>
                <div className="fiscal-overview-bar-labels">
                    {breakdown(cards[2], t('taxRelated'), expanded)}
                    {breakdown(cards[3], t('nonTax'), expanded)}
                    {otherExpenses ?
                        <span className="is-other-expense">
                            {expanded ? <><span>{t('vatPaymentsOther')}</span><b>{chartEuro(otherExpenses, locale)}</b></> : <>
                                <span className="hidden-xs-up">{t('vatOther')}</span>
                                <span className="hidden-xs-down">{t('vatPaymentsOther')}</span>
                            </>}
                            <strong>{otherExpensePercentage.toFixed(1)}%</strong>
                        </span> : null}
                </div>
            </div>
        </div>
        <div className="fiscal-overview-balances">
            <div>
                <span>{t('operatingTaxBalance')}</span>
                <strong className={moneyTone(fiscalBalance)}>{chartEuro(fiscalBalance, locale)}</strong>
                <small>{t('taxableSalesMinusTaxRelatedExpenses')}</small>
            </div>
            <div>
                <span>{t('nonTaxBalance')}</span>
                <strong className={moneyTone(nonFiscalBalance)}>{chartEuro(nonFiscalBalance, locale)}</strong>
                <small>{t('nonTaxableIncomeMinusNonTax')}</small>
            </div>
        </div>
        <p className="fiscal-overview-note">{t('theOperatingTaxBalanceComparesRecorded')}</p>
    </>;

    return <ExpandableChart chart="fiscal" showTitle presentation={comparison(true)}
        className="card fiscal-non-fiscal-overview" aria-label={t('taxAndNonTaxOverview')}>
        <div className="card-heading-row">
            <div>
                <h2>{t('taxAndNonTaxOverview')}</h2>
                <p className="muted">{t('incomeAndExpenseBreakdownForThe')}</p>
            </div>
            <span className="badge">{periodType === 'quarter' ? t('quarterNumber', {v0: Math.ceil(periods[0].month / 3)}) : t('year')} {year}</span>
        </div>
        <div className="fiscal-overview-matrix">
            {cards.map(item =>
                <Link className={`fiscal-overview-metric ${item.className}`} href={item.href} key={item.label}>
                    <span>{item.label}</span>
                    <strong>{chartEuro(item.value, locale)}</strong>
                    <div className="fiscal-overview-percentage">
                        <strong>{item.percentage.toFixed(1)}%</strong>
                        <span>{item.percentageOf}</span>
                    </div>
                </Link>)}
        </div>
        {comparison(false)}
    </ExpandableChart>;
}

export function MonthlyProfitComparisonChart({months, year, mode, returnTo}: { months: DashboardMonth[]; year: number; mode: 'overall' | 'fiscal'; returnTo: string }) {
    const t = useTranslations('analytics');
    const locale = useLocale();
    const isFiscal = mode === 'fiscal';
    const displayedNetProfit = (month: DashboardMonth) => isFiscal ? month.totals.utileFiscale : month.totals.utileNetto;
    const monthReportLink = (year: number, month: number) => `/months/${year}/${month}?mode=${mode}&returnTo=${encodeURIComponent(returnTo)}`;
    const totalIncome = months.reduce((sum, month) => sum + month.totals.incassoTotale, 0);
    const totalNetProfit = months.reduce((sum, month) => sum + month.totals.utileNetto, 0);
    const totalFiscalProfit = months.reduce((sum, month) => sum + month.totals.utileFiscale, 0);
    const monthlyRatio = (value: number, income: number) => {
        const ratio = income ? value / Math.abs(income) * 100 : 0;
        return Math.abs(ratio) < 0.05 ? 0 : ratio;
    };
    const rows = months.map(month => {
        const series = [
            {label: t('grossMargin'), short: t('gross'), value: month.totals.utileLordo, tone: 'is-gross'},
            ...(!isFiscal ? [{label: t('netProfit'), short: t('net'), value: month.totals.utileNetto, tone: 'is-net'}] : []),
            {label: isFiscal ? t('netOfVat') : t('taxableProfit'), short: isFiscal ? t('net') : t('tax'), value: month.totals.utileFiscale, tone: 'is-fiscal'}
        ].map(item => ({...item, percentage: monthlyRatio(item.value, month.totals.incassoTotale)}));
        return {month, series};
    });
    const ratios = rows.flatMap(row => row.series.map(item => item.percentage));
    const hasNegativeValues = ratios.some(value => Number.isFinite(value) && value < 0);
    const negativeExtent = hasNegativeValues ? Math.max(...ratios.map(value => Math.max(-value, 0)), 0) : 0;
    const totalExtent = Math.max(negativeExtent + 100, 1);
    const zeroPosition = Math.min(25, negativeExtent / totalExtent * 100);
    const annualRatio = (value: number) => totalIncome ? value / Math.abs(totalIncome) * 100 : 0;
    const rankedMonths = months.filter(month => month.totals.incassoTotale || month.totals.speseTotali);
    const bestMonth = rankedMonths.reduce<DashboardMonth | null>(
        (best, month) => !best || displayedNetProfit(month) > displayedNetProfit(best) ? month : best,
        null
    );
    const worstMonth = rankedMonths.reduce<DashboardMonth | null>(
        (worst, month) => !worst || displayedNetProfit(month) < displayedNetProfit(worst) ? month : worst,
        null
    );
    const barStyle = (percentage: number) => {
        const boundedPercentage = percentage < 0
            ? Math.max(percentage, -negativeExtent)
            : Math.min(percentage, 100);
        // Compress the negative range into at most a quarter of the track.
        const width = boundedPercentage < 0
            ? Math.abs(boundedPercentage) / negativeExtent * zeroPosition
            : boundedPercentage / 100 * (100 - zeroPosition);
        return {
            left: percentage < 0 ? `${zeroPosition - width}%` : `${zeroPosition}%`,
            width: `${width}%`
        };
    };

    return <ExpandableChart chart="results" className="card dashboard-insight-card monthly-profit-comparison-card report-monthly-analysis" aria-label={t('monthlyTrendAndReport')}>
        <div className="card-heading-row">
            <div>
                <h2>{t('monthlyTrendAndReport')}</h2>
                <p className="muted">{isFiscal ? t('incomeExpensesGrossMarginAndProfit') : t('incomeExpensesNetProfitAndTaxable')} {t('byMonthForTheSelectedPeriod')}{year}).</p>
            </div>
            <div className="dashboard-chart-main-totals">
                <div className="dashboard-chart-main-total">
                    <span>{t('periodIncome')}</span>
                    <strong>{chartEuro(totalIncome, locale)}</strong>
                    <span className="dashboard-chart-main-total-percent text-muted">100%</span>
                </div>
                {!isFiscal ? <div className="dashboard-chart-main-total">
                    <span className="">{t('netProfitForPeriod')} </span>
                    <strong className={moneyTone(totalNetProfit)}>{chartEuro(totalNetProfit, locale)}</strong>
                    <span className="dashboard-chart-main-total-percent text-green">{annualRatio(totalNetProfit).toFixed(1)}%</span>
                </div> : null}
                <div className="dashboard-chart-main-total">
                    <span className="">{isFiscal ? t('netForPeriod') : t('taxableProfitForPeriod')}</span>
                    <strong className={moneyTone(totalFiscalProfit)}>{chartEuro(totalFiscalProfit, locale)}</strong>
                    <span className="dashboard-chart-main-total-percent text-secondary">{annualRatio(totalFiscalProfit).toFixed(1)}%</span>
                </div>
            </div>
        </div>
        <div className="monthly-profit-comparison-legend" aria-label={t('chartLegend')}>
            <span className="is-gross">{t('grossMargin')}</span>
            {!isFiscal ? <span className="is-net">{t('netProfit')}</span> : null}
            <span className="is-fiscal">{isFiscal ? t('net') : t('taxableProfit')}</span>
            <small>{t('percentagesAreBasedOnMonthlyIncome')}</small>
        </div>
        {months.length ? <div className="monthly-profit-comparison-list">
            {rows.map(({month, series}) => {
                const isBest = bestMonth?.month === month.month && bestMonth?.year === month.year;
                const isWorst = worstMonth?.month === month.month && worstMonth?.year === month.year && worstMonth !== bestMonth;
                return <div className={`monthly-profit-comparison-row ${isBest ? 'is-best' : ''} ${isWorst ? 'is-worst' : ''}`}
                            key={`${month.year}-${month.month}`}>
                    <div className="monthly-profit-comparison-month">
                        <Link href={monthReportLink(month.year, month.month)}>{capitalizedMonthName(month.month, locale)}</Link>
                        {isBest ? <small>{t('best')}</small> : isWorst ? <small>{t('weakest')}</small> : null}
                    </div>
                    <div className="monthly-performance-cashflow">
                        <div><span>{t('incomePlural')}</span><strong>{chartEuro(month.totals.incassoTotale, locale)}</strong></div>
                        <div><span>{t('expenses')}</span><strong>{chartEuro(month.totals.speseTotali, locale)}</strong></div>
                    </div>
                    <div className="monthly-profit-comparison-series">
                        {series.map(({label, short, value, tone, percentage}) => {
                            return <div key={tone}>
                                <ChartLabel expanded={label}>{short}</ChartLabel>
                                <div className={`monthly-profit-comparison-axis ${hasNegativeValues ? 'has-negative-values' : ''}`}
                                     aria-label={t('ofIncomeIn', {v0: label, v1: percentage.toFixed(1), v2: capitalizedMonthName(month.month, locale)})}>
                                    <i className={value < 0 ? 'is-negative' : tone} style={barStyle(percentage)}/>
                                    {hasNegativeValues ? <b style={{left: `${zeroPosition}%`}}/> : null}
                                </div>
                                <strong className={moneyTone(value)}>{chartEuro(value, locale)}</strong>
                                <em className={moneyTone(value)}>{percentage.toFixed(1)}%</em>
                            </div>;
                        })}
                    </div>
                    <details className="monthly-performance-details">
                        <summary>{t('showDetails')}</summary>
                        <div>
                            <span>{t('nonTaxableIncome')} <strong>{chartEuro(month.totals.incassoNonFiscale, locale)}</strong></span>
                            <span>{t('nonTaxExpenses')} <strong>{chartEuro(month.totals.usciteNonFiscali, locale)}</strong></span>
                            <span>{t('unpaidExpenses')} <strong>{chartEuro(month.totals.nonSaldato, locale)}</strong></span>
                            <span>{t('vatBalance')} <strong className={moneyTone(month.totals.debitoIva)}>{chartEuro(month.totals.debitoIva, locale)}</strong></span>
                            <Link className="btn btn-lg btn-link" href={monthReportLink(month.year, month.month)}>{t('openMonthlyReport')}</Link>
                        </div>
                    </details>
                </div>;
            })}
        </div> : <p className="muted">{t('noMonthlyProfitDataForThe')}</p>}
    </ExpandableChart>;
}
