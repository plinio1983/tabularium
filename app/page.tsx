import {accountingYear} from '@/lib/accounting-year';
import {getTranslations, getLocale} from 'next-intl/server';
import {useLocale, useTranslations} from 'next-intl';
import {dashboardVatChecks} from '@/lib/vat-reconciliation';
import {vatBalance, vatCents} from '@/lib/vat-adjustment';
import InfoHint from '@/components/InfoHint';
import DashboardSearch from '@/components/DashboardSearch';
import type {ReactNode} from 'react';
import Link from 'next/link';
import {prisma} from '@/lib/prisma';
import YearNavigation from '@/components/YearNavigation';
import {getReportDataYears} from '@/lib/report-data-years';
import {euro, moneyTone, monthName} from '@/lib/money';
import {
    fiscalQuarterMonthsByIndex,
    getAccountingDashboardReport,
    getDashboardCashMonthSummary,
    getDashboardCashPeriodSummary
} from '@/lib/reports';
import DashboardFiscalAjax from '@/components/DashboardFiscalAjax';
import DashboardTasks from '@/components/DashboardTasks';
import {requireWorkspace} from '@/lib/auth';
import {calendarDayNumber, yearMonthInTimeZone} from '@/lib/company-time';
import NewExpensePanel from '@/components/NewExpensePanel';
import NewIncomePanel from '@/components/NewIncomePanel';
import ExpenseNewTriggerButton from '@/components/ExpenseNewTriggerButton';
import {orderBanks, orderExpenseCategories, orderPaymentMethods} from '@/lib/workspace-defaults';
import {groupedChartData} from '@/components/ReportAnalysisCharts';

function fiscalQuarterLabel(periods: Array<{ year: number; month: number }>) {
    if (!periods.length) return '-';
    const first = periods[0];
    const last = periods[periods.length - 1];
    return `${monthName(first.month)} ${first.year} - ${monthName(last.month)} ${last.year}`;
}

function parseMonthSelection(value: string | undefined, fallbackYear: number, fallbackMonth: number) {
    if (!value || !/^\d{4}-\d{2}$/.test(value)) return {year: fallbackYear, month: fallbackMonth};
    const [year, month] = value.split('-').map(Number);
    return {year, month};
}

function parseYearSelection(value: string | undefined, fallbackYear: number) {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed >= 2000 && parsed <= 2100 ? parsed : fallbackYear;
}

function parseQuarterSelection(value: string | undefined, fallbackYear: number, fallbackQuarterIndex: number) {
    const match = value?.match(/^(\d{4})-Q([1-4])$/);
    if (!match) return {year: fallbackYear, quarterIndex: fallbackQuarterIndex};
    return {year: Number(match[1]), quarterIndex: Number(match[2]) - 1};
}

function monthValue(year: number, month: number) {
    return `${year}-${String(month).padStart(2, '0')}`;
}

function quarterValue(year: number, quarterIndex: number) {
    return `${year}-Q${quarterIndex + 1}`;
}

function capitalizedMonthName(month: number, locale = 'it-IT') {
    const name = monthName(month, locale);
    return name ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : name;
}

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

function monthReportLink(year: number, month: number) {
    return `/months/${year}/${month}?returnTo=${encodeURIComponent('/')}`;
}

function dateRangeForMonth(year: number, month: number) {
    const from = new Date(year, month - 1, 1);
    const to = new Date(year, month, 0);
    return {
        from: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`,
        to: `${to.getFullYear()}-${String(to.getMonth() + 1).padStart(2, '0')}-${String(to.getDate()).padStart(2, '0')}`
    };
}

function dateRangeLink(path: '/expenses' | '/incomes', year: number, month: number, extra?: Record<string, string>) {
    const range = dateRangeForMonth(year, month);
    const query = new URLSearchParams(path === '/expenses'
        ? {orderDateFrom: range.from, orderDateTo: range.to}
        : {creditDateFrom: range.from, creditDateTo: range.to});
    Object.entries(extra ?? {}).forEach(([key, value]) => query.set(key, value));
    return `${path}?${query.toString()}`;
}

function SummaryMetric({label, value, highlight = false, warning = false, vat = false, href}: {
    label: string;
    value: number;
    highlight?: boolean;
    warning?: boolean;
    vat?: boolean;
    href?: string
}) {
    const locale = useLocale();
    const boxClass = ["summary-metric", href ? "summary-metric-link" : "", highlight ? "summary-metric-highlight" : "", warning ? "summary-metric-warning" : "", vat ? "summary-metric-vat" : ""].filter(Boolean).join(' ');
    const valueClass = [highlight ? 'money-highlight' : '', warning ? 'money-warning' : '', vat ? 'money-vat' : ''].filter(Boolean).join(' ');
    const content = <><span>{label}</span><strong className={moneyTone(value, valueClass)}>{euro(value, locale)}</strong></>;
    return href ? <Link className={boxClass} href={href}>{content}</Link> : <div className={boxClass}>{content}</div>;
}

function CountMetric({label, value, warning = false, href}: {
    label: string;
    value: number;
    warning?: boolean;
    href?: string
}) {
    const boxClass = ["summary-metric", href ? "summary-metric-link" : "", warning ? "summary-metric-warning" : ""].filter(Boolean).join(' ');
    const content = <><span>{label}</span><strong className={warning ? 'money-warning' : ''}>{value}</strong></>;
    return href ? <Link className={boxClass} href={href}>{content}</Link> : <div className={boxClass}>{content}</div>;
}

function FiscalSummaryCard({
                               title,
                               subtitle,
                               totals,
                               selector,
                               expensesHref,
                               unpaidExpensesHref,
                               incomesHref,
                               invoicesNotSentHref,
                               invoicesNotReceivedHref,
                               overdueExpensesHref,
                               fiscalOnly = false
                           }: {
    title: string;
    subtitle: string;
    totals: any;
    selector: ReactNode;
    expensesHref: string;
    unpaidExpensesHref: string;
    incomesHref: string;
    invoicesNotSentHref: string;
    invoicesNotReceivedHref: string;
    overdueExpensesHref: string;
    fiscalOnly?: boolean;
}) {
    return <div className="card fiscal-summary-card">
        <div className="card-heading-row">
            <div>
                <h2>{title}</h2>
                <p className="muted">{subtitle}</p>
            </div>
            {selector}
        </div>
        <div className="summary-metrics-grid summary-metrics-grid-priority fiscal-summary-metrics-ordered">
            {fiscalOnly ? <>
                <SummaryMetric label="Entrate fiscali" value={totals.incassoFiscale} highlight href={incomesHref}/>
                <SummaryMetric label="Imponibile" value={totals.imponibileIncassi} highlight/>
                <SummaryMetric label="Spese fiscali" value={totals.usciteFiscali} highlight href={expensesHref}/>
                <SummaryMetric label="Utile fiscale" value={totals.utileFiscale} highlight/>
                <SummaryMetric label="Non saldato" value={totals.nonSaldato} warning={totals.nonSaldato > 0}
                               href={unpaidExpensesHref}/>
                <CountMetric label="Pagamenti scaduti" value={totals.fattureScaduteCount}
                             warning={totals.fattureScaduteCount > 0} href={overdueExpensesHref}/>
                <SummaryMetric label="Previsione saldo IVA" value={totals.debitoIva} highlight vat/>
                <CountMetric label="Fatture non inviate" value={totals.fattureNonInviate}
                             warning={totals.fattureNonInviate > 0} href={invoicesNotSentHref}/>
                <CountMetric label="Fatture non ricevute" value={totals.fattureNonRicevute}
                             warning={totals.fattureNonRicevute > 0} href={invoicesNotReceivedHref}/>
            </> : <>
                <SummaryMetric label="Entrate totali" value={totals.incassoTotale} highlight href={incomesHref}/>
                <SummaryMetric label="Utile netto" value={totals.utileNetto} highlight/>
                <SummaryMetric label="Utile fiscale" value={totals.utileFiscale} highlight/>
                <SummaryMetric label="Spese totali" value={totals.speseTotali} highlight href={expensesHref}/>
                <SummaryMetric label="Non saldato" value={totals.nonSaldato} warning={totals.nonSaldato > 0}
                               href={unpaidExpensesHref}/>
                <SummaryMetric label="Pagamenti scaduti" value={totals.fattureScadute}
                               warning={totals.fattureScadute > 0} href={overdueExpensesHref}/>
                <SummaryMetric label="Previsione saldo IVA" value={totals.debitoIva} highlight vat/>
                <CountMetric label="Fatture non inviate" value={totals.fattureNonInviate}
                             warning={totals.fattureNonInviate > 0} href={invoicesNotSentHref}/>
                <CountMetric label="Fatture non ricevute" value={totals.fattureNonRicevute}
                             warning={totals.fattureNonRicevute > 0} href={invoicesNotReceivedHref}/>
            </>}
        </div>
    </div>;
}

function MonthlyTrendCard({
                              title,
                              subtitle,
                              totals,
                              selector,
                              expensesHref,
                              unpaidExpensesHref,
                              incomesHref,
                              overdueExpensesHref
                          }: {
    title: string;
    subtitle: string;
    totals: any;
    selector: ReactNode;
    expensesHref: string;
    unpaidExpensesHref: string;
    incomesHref: string;
    overdueExpensesHref: string;
}) {
    return <div className="card fiscal-summary-card monthly-trend-card">
        <div className="card-heading-row">
            <div>
                <h2>{title}</h2>
                <p className="muted">{subtitle}</p>
            </div>
            {selector}
        </div>
        <div className="summary-metrics-grid summary-metrics-grid-priority fiscal-summary-metrics-ordered">
            <SummaryMetric label="Entrate totali" value={totals.incassoTotale} highlight href={incomesHref}/>
            <SummaryMetric label="Spese totali" value={totals.speseTotali} highlight href={expensesHref}/>
            <SummaryMetric label="Utile netto" value={totals.utileNetto} highlight/>
            <SummaryMetric label="Spese non fiscali" value={totals.usciteNonFiscali} warning={totals.usciteNonFiscali > 0} href={expensesHref}/>
            <SummaryMetric label="Non saldato" value={totals.nonSaldato} warning={totals.nonSaldato > 0} href={unpaidExpensesHref}/>
            <CountMetric label="Pagamenti scaduti" value={totals.fattureScaduteCount} warning={totals.fattureScaduteCount > 0} href={overdueExpensesHref}/>
        </div>
    </div>;
}

function MoneyCell({value, highlight = false, tone = ''}: { value: number; highlight?: boolean; tone?: string }) {
    return <strong
        className={moneyTone(value, [highlight ? 'money-highlight' : '', tone].filter(Boolean).join(' '))}>{euro(value)}</strong>;
}

function AnnualMoneyWithRatio({
                                  value,
                                  denominator,
                                  highlight = false,
                                  percentageOverride,
                                  denominatorLabel = 'entrate totali'
                              }: {
    value: number;
    denominator: number;
    highlight?: boolean;
    percentageOverride?: number;
    denominatorLabel?: string;
}) {
    const percentage = percentageOverride ?? (denominator ? value / denominator * 100 : null);
    return <span className="dashboard-annual-value-with-ratio">
        <strong className={moneyTone(value, highlight ? 'money-highlight' : '')}>{euro(value)}</strong>
        <small aria-label={percentage === null ? 'Percentuale non disponibile' : `${percentage.toFixed(1)} percento delle ${denominatorLabel}`}>
            {percentage === null ? '—' : `${percentage.toFixed(1)}%`}
        </small>
    </span>;
}

function MobileMoneyCell({value}: { value: number }) {
    const formatted = new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(value);
    return <strong className={moneyTone(value)}>{formatted}</strong>;
}

function MobileMoneyCellNoFormat({value, tone = ''}: { value: number; tone?: string }) {
    const formatted = new Intl.NumberFormat('it-IT', {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0
    }).format(value);
    return <strong className={tone}>{formatted}</strong>;
}

function MobilePercentCell({value, total, tone = ''}: { value: number; total: number; tone?: string }) {
    const percentage = total ? value / total : 0;
    const label = new Intl.NumberFormat('it-IT', {
        style: 'percent',
        maximumFractionDigits: 0
    }).format(percentage);
    const className = percentage <= 0 ? `${tone}` : (tone ? `${tone}` : '');
    return <strong className={className}>{label}</strong>;
}

function PercentCell({value, total, tone = ''}: { value: number; total: number; tone?: string }) {
    const percentage = total ? value / total : 0;
    const label = new Intl.NumberFormat('it-IT', {
        style: 'percent',
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
    }).format(percentage);
    if (percentage <= 0) {
        return <strong className={`badge muted ${tone}`}>{label}</strong>;
    }
    return <strong className={tone ? `badge color-badge ${tone}` : 'badge'}>{label}</strong>;
}

function nonFiscalExpensePercentTone(value: number, total: number) {
    const percentage = total ? value / total : 0;
    if (percentage > 0.45) return 'tone-critical';
    if (percentage > 0.25) return 'tone-warning';
    if (percentage === 0) return 'money-zero';
    return '';
}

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

type DashboardPieItem = {
    name: string;
    code: string;
    total: number;
    visualValue?: number;
    href?: string;
};

function DashboardPieChart({
                               title,
                               description,
                               badge,
                               secondaryBadge,
                               data,
                               total,
                               visualTotal = total,
                               percentageTotal,
                               centerLabel = 'Totale',
                               centerValue,
                               centerDetail,
                               emptyMessage,
                               remainderLabel,
                               remainderName
                           }: {
    title: string;
    description: string;
    badge: ReactNode | null;
    secondaryBadge?: ReactNode;
    data: DashboardPieItem[];
    total: number;
    visualTotal?: number;
    percentageTotal?: number;
    centerLabel?: string;
    centerValue?: string;
    centerDetail?: string | null;
    emptyMessage: string;
    remainderLabel?: string;
    remainderName?: string;
}) {
    const chartValue = (item: DashboardPieItem) => item.visualValue ?? item.total;
    const chartTotal = data.reduce((sum, item) => sum + chartValue(item), 0);
    const denominator = Math.max(visualTotal, chartTotal);
    const percentageDenominator = percentageTotal ?? denominator;
    let cursor = 0;
    const segments = data.map((item, index) => {
        const start = denominator ? (cursor / denominator) * 100 : 0;
        cursor += chartValue(item);
        const end = denominator ? (cursor / denominator) * 100 : 0;
        return `${dashboardChartColors[index % dashboardChartColors.length]} ${start.toFixed(3)}% ${end.toFixed(3)}%`;
    });
    if (denominator > chartTotal) {
        segments.push(`#eef1f7 ${((chartTotal / denominator) * 100).toFixed(3)}% 100%`);
    }
    const background = segments.length ? `conic-gradient(${segments.join(', ')})` : undefined;
    const legendContent = <>
        {data.map((item, index) => {
            const percentage = percentageDenominator ? (chartValue(item) / percentageDenominator) * 100 : 0;
            const barWidth = Math.min(percentage, 100);
            const rowContent = <>
                <div className="composition-pie-legend-row">
                    <span className="composition-pie-dot" style={{background: dashboardChartColors[index % dashboardChartColors.length]}}/>
                    <div>
                        <strong className="hidden-mobile">{item.code}</strong>
                        <span>{item.name}</span>
                    </div>
                    <div className="flex-grow justify-end">
                        <strong className={moneyTone(item.total)}>{chartEuro(item.total)}</strong>
                        <small>{percentage.toFixed(1)}%</small>
                    </div>
                </div>
                <div className="composition-pie-bar" style={{
                    width: `${barWidth.toFixed(1)}%`,
                    background: dashboardChartColors[index % dashboardChartColors.length]
                }}/>
            </>;
            return item.href ?
                <Link className="composition-pie-row-wrap composition-pie-row-link" href={item.href} key={`${item.code}-${item.name}`}>{rowContent}</Link> :
                <div className="composition-pie-row-wrap" key={`${item.code}-${item.name}`}>{rowContent}</div>;
        })}
        {denominator > chartTotal && remainderLabel && remainderName ? <div className="composition-pie-legend-row">
            <span className="composition-pie-dot composition-pie-dot-muted"/>
            <div><strong>{remainderLabel}</strong><span>{remainderName}</span></div>
            <div>
                <strong>{chartEuro(denominator - chartTotal)}</strong><small>{(((denominator - chartTotal) / percentageDenominator) * 100).toFixed(1)}%</small>
            </div>
        </div> : null}
    </>;

    return <div className="card category-chart-card composition-pie-card">
        <div className="card-heading-row">
            <div>
                <div className="info-title-row"><h2>{title}</h2><InfoHint compactOnly title="Come leggere il grafico">{description}</InfoHint></div><p className="muted info-hint-desktop-text">{description}</p>
            </div>
            {badge || secondaryBadge ? <div className="dashboard-chart-main-totals">
                {badge ? <div className="dashboard-chart-main-total">{badge}</div> : null}
                {secondaryBadge ? <div className="dashboard-chart-main-total">{secondaryBadge}</div> : null}
            </div> : null}
        </div>
        {data.length && denominator > 0 ? <div className="composition-pie-layout">
            <div className="composition-pie" style={{background}} aria-label={title}>
                <div>
                    <span>{centerLabel}</span>
                    <strong className="main-label">{centerValue ?? chartEuro(total)}</strong>
                    {centerDetail === null ? null : <span>{centerDetail ?? chartEuro(total.toFixed(2))}</span>}
                </div>
            </div>
            <div className="composition-pie-legend dashboard-pie-legend-desktop">{legendContent}</div>
            <details className="dashboard-pie-legend-collapsible">
                <summary>
                    <span className="dashboard-pie-legend-show">Mostra legenda</span>
                    <span className="dashboard-pie-legend-hide">Nascondi legenda</span>
                    <span className="dashboard-pie-legend-caret" aria-hidden="true">⌄</span>
                </summary>
                <div className="composition-pie-legend">{legendContent}</div>
            </details>
        </div> : <p className="muted">{emptyMessage}</p>}
    </div>;
}

function groupedExpenseIncomeImpactData(data: Array<{
    name: string;
    code: string;
    total: number
}>, incomeTotal: number) {
    return incomeTotal > 0 ? data.reduce((items, item) => {
        const percentage = (item.total / incomeTotal) * 100;
        if (percentage >= 5) return [...items, item];
        const other = items.find(entry => entry.code === 'ALTRO');
        if (other) {
            other.total += item.total;
            return items;
        }
        return [...items, {name: 'Altro', code: 'ALTRO', total: item.total}];
    }, [] as Array<{ name: string; code: string; total: number }>).sort((a, b) => b.total - a.total) : data;
}

function ExpenseCategoryIncomeImpactChart({
                                              data,
                                              incomeTotal
                                          }: {
    data: Array<{ name: string; code: string; total: number }>;
    incomeTotal: number;
}) {
    const groupedData = groupedChartData(groupedExpenseIncomeImpactData(data, incomeTotal));
    const expenseTotal = groupedData.reduce((sum, item) => sum + item.total, 0);
    return <DashboardPieChart
        title="Impatto delle spese sulle entrate"
        description="Percentuale di ogni categoria spese rispetto alle entrate totali dell’anno fiscale."
        badge={<><span>Entrate totali</span><strong>{chartEuro(incomeTotal)}</strong></>}
        secondaryBadge={<><span>Spese totali</span><strong>{chartEuro(expenseTotal)}</strong></>}
        data={groupedData}
        total={expenseTotal}
        visualTotal={Math.max(incomeTotal, expenseTotal)}
        percentageTotal={incomeTotal}
        centerLabel="Spese"
        centerValue={incomeTotal ? `${((expenseTotal / incomeTotal) * 100).toFixed(1)}%` : '0%'}
        emptyMessage="Nessuna entrata disponibile per calcolare l’impatto percentuale."
        remainderLabel="RESTO"
        remainderName="Entrate residue"
    />;
}

function ProfitabilitySummaryCard({totals, year, periodLabel}: { totals: any; year: number; periodLabel: string }) {
    const t = useTranslations('analytics');
    const locale = useLocale();
    const income = totals.incassoTotale;
    const items = [
        {label: t('grossMargin'), value: totals.utileLordo, formula: t('incomeMinusTotalExpenses'), className: 'is-gross'},
        {
            label: t('netProfit'),
            value: totals.utileNetto,
            formula: t('grossMarginMinusEstimatedVatBalance'),
            className: 'is-net'
        },
        {
            label: t('taxableProfit'),
            value: totals.utileFiscale,
            formula: t('taxableIncomeMinusEligibleCosts'),
            className: 'is-fiscal'
        },
        {
            label: t('taxableIncome'),
            value: totals.imponibileIncassi,
            formula: t('taxableSalesMinusOutputVat'),
            className: 'is-taxable',
            secondary: true
        }
    ];
    const ratio = (value: number) => income ? value / Math.abs(income) * 100 : 0;

    return <section className="card profitability-summary-card">
        <div className="card-heading-row profitability-summary-heading">
            <div>
                <span className="profitability-summary-eyebrow">{t('consolidatedProfitability')}</span>
                <h2>{t('marginsAndProfits')}</h2>
                <p className="muted">{t('period')} {periodLabel} {t('taxYear')} {year}</p>
            </div>
            <div className="profitability-summary-reference">
                <span>{t('referenceIncome')}</span>
                <strong>{chartEuro(income, locale)}</strong>
                <small>{t('percentageBase')}</small>
            </div>
        </div>
        <div className="profitability-summary-kpis">
            {items.map(item => {
                const percentage = ratio(item.value);
                return <article className={`profitability-summary-kpi ${item.className} ${item.secondary ? 'is-secondary' : ''}`} key={item.label}>
                    <span>{item.label}</span>
                    <strong className={moneyTone(item.value)}>{chartEuro(item.value, locale)}</strong>
                    <div className={moneyTone(item.value, 'profitability-summary-percentage')}>
                        <b>{percentage.toFixed(1)}%</b>
                        <small>{t('ofIncome')}</small>
                    </div>
                    <small className="profitability-summary-formula">{item.formula}</small>
                </article>;
            })}
        </div>
        <div className="profitability-summary-footer">
            <span>{t('totalExpenses')} <strong>{chartEuro(totals.speseTotali, locale)}</strong></span>
            <span>{t('estimatedVatBalance')} <strong className={moneyTone(totals.debitoIva)}>{chartEuro(totals.debitoIva, locale)}</strong></span>
        </div>
    </section>;
}

function AnnualProfitOverview({totals, year}: { totals: any; year: number }) {
    const incomeTotal = totals.incassoTotale;
    const percentage = (value: number) => incomeTotal ? value / incomeTotal * 100 : 0;
    const items = [
        {label: 'Margine lordo', value: totals.utileLordo, className: 'is-gross-margin'},
        {label: 'Utile netto', value: totals.utileNetto, className: 'is-net-profit'},
        {label: 'Utile fiscale', value: totals.utileFiscale, className: 'is-fiscal-profit'},
        {label: 'Imponibile', value: totals.imponibileIncassi, className: 'is-taxable-income'}
    ];

    return <section className="card annual-profit-overview">
        <div className="card-heading-row">
            <div>
                <div className="info-title-row"><h2>Margini e redditività</h2><InfoHint compactOnly title="Come leggere il riepilogo">Valori annuali e incidenza sulle entrate totali nel {year}.</InfoHint></div><p className="muted info-hint-desktop-text">Valori annuali e incidenza sulle entrate totali nel {year}.</p>
            </div>
        </div>
        <div className="fiscal-overview-matrix annual-profit-overview-matrix">
            {items.map(item => {
                const ratio = percentage(item.value);
                return <div className={`fiscal-overview-metric ${item.className}`} key={item.label}>
                    <span>{item.label}</span>
                    <strong className={moneyTone(item.value)}>{chartEuro(item.value)}</strong>
                    <span className={moneyTone(item.value, 'annual-profit-percentage')}>{ratio.toFixed(1)}%</span>
                    <small>delle entrate totali</small>
                </div>;
            })}
        </div>
    </section>;
}

function NetProfitByIncomeChannelChart({
                                           data,
                                           profit,
                                           incomeTotal,
                                           year,
                                           label
                                       }: {
    data: Array<{ name: string; code: string; total: number }>;
    profit: number;
    incomeTotal: number;
    year: number;
    label: 'netto' | 'fiscale';
}) {
    const positiveProfit = Math.max(profit, 0);
    const titleLabel = `Utile ${label}`;
    const allocatedData = incomeTotal > 0
        ? data.map(item => ({
            ...item,
            total: positiveProfit * (item.total / incomeTotal)
        })).filter(item => item.total > 0)
        : [];

    return <DashboardPieChart
        title={`${titleLabel} per canale e categoria`}
        description={`${titleLabel} ripartito in proporzione alle entrate per canale di vendita e categoria nell’anno fiscale ${year}.`}
        badge={<>{titleLabel} {chartEuro(profit)}</>}
        data={allocatedData}
        total={positiveProfit}
        centerLabel={titleLabel}
        emptyMessage={`Nessun utile ${label} positivo disponibile per la ripartizione.`}
    />;
}

function MonthlyProfitPieChart({months, totalProfit, year, kind}: {
    months: Array<{
        year: number;
        month: number;
        totals: { utileLordo: number; utileNetto: number; utileFiscale: number }
    }>;
    totalProfit: number;
    year: number;
    kind: 'lordo' | 'netto' | 'fiscale';
}) {
    const titleLabel = kind === 'lordo' ? 'Margine lordo' : `Utile ${kind}`;
    const data = months.map(month => {
        const profit = kind === 'lordo'
            ? month.totals.utileLordo
            : kind === 'netto' ? month.totals.utileNetto : month.totals.utileFiscale;
        return {
            name: capitalizedMonthName(month.month),
            code: capitalizedMonthName(month.month).slice(0, 3).toUpperCase(),
            total: profit,
            visualValue: Math.abs(profit),
            href: monthReportLink(month.year, month.month)
        };
    });
    const absoluteProfitTotal = data.reduce((sum, item) => sum + item.visualValue, 0);

    return <DashboardPieChart
        title={`Report ${titleLabel} per mese`}
        description={`Distribuzione del ${titleLabel.toLocaleLowerCase('it-IT')} per mese nel ${year}. Le fette negative usano l’ampiezza assoluta e mantengono il segno in legenda.`}
        badge={<>{titleLabel} {chartEuro(totalProfit)}</>}
        data={data}
        total={totalProfit}
        visualTotal={absoluteProfitTotal}
        percentageTotal={absoluteProfitTotal}
        centerLabel={titleLabel}
        centerValue={chartEuro(totalProfit)}
        centerDetail={null}
        emptyMessage={`Nessun ${titleLabel.toLocaleLowerCase('it-IT')} disponibile per l’anno selezionato.`}
    />;
}

function QuarterlyVatBalancePieChart({months, year}: {
    months: Array<{
        year: number;
        month: number;
        totals: { ivaGenerataIncassi: number; ivaVersataSpese: number }
    }>;
    year: number;
}) {
    const data = [0, 1, 2, 3].map(quarterIndex => {
        const quarterMonths = months.filter(month => Math.floor((month.month - 1) / 3) === quarterIndex);
        const vatBalance = quarterMonths.reduce(
            (sum, month) => sum + month.totals.ivaGenerataIncassi - month.totals.ivaVersataSpese,
            0
        );
        const firstMonth = quarterIndex * 3 + 1;
        const lastMonth = firstMonth + 2;
        return {
            name: `${capitalizedMonthName(firstMonth)} – ${capitalizedMonthName(lastMonth)}`,
            code: `T${quarterIndex + 1}`,
            total: vatBalance,
            visualValue: Math.abs(vatBalance)
        };
    });
    const totalVatBalance = data.reduce((sum, item) => sum + item.total, 0);
    const absoluteVatBalanceTotal = data.reduce((sum, item) => sum + item.visualValue, 0);

    return <DashboardPieChart
        title="Saldo IVA per trimestre"
        description={`IVA generata sulle entrate meno IVA versata con le spese fiscali, aggregata per trimestre nel ${year}. Le fette negative mantengono il segno in legenda.`}
        badge={<>Saldo IVA {chartEuro(totalVatBalance)}</>}
        data={data}
        total={totalVatBalance}
        visualTotal={absoluteVatBalanceTotal}
        percentageTotal={absoluteVatBalanceTotal}
        centerLabel="Saldo IVA"
        centerValue={chartEuro(totalVatBalance)}
        centerDetail={null}
        emptyMessage="Nessun saldo IVA trimestrale disponibile per l’anno selezionato."
    />;
}

function MonthlyNonFiscalRatioChart({
                                        months,
                                        year
                                    }: {
    months: Array<{ year: number; month: number; totals: any }>;
    year: number;
}) {
    const totalIncome = months.reduce((sum, month) => sum + month.totals.incassoTotale, 0);
    const totalNonFiscalExpenses = months.reduce((sum, month) => sum + month.totals.usciteNonFiscali, 0);
    const totalNonFiscalIncomes = months.reduce((sum, month) => sum + month.totals.incassoNonFiscale, 0);
    const expenseYearPercentage = totalIncome ? (totalNonFiscalExpenses / totalIncome) * 100 : 0;
    const incomeYearPercentage = totalIncome ? (totalNonFiscalIncomes / totalIncome) * 100 : 0;

    return <section className="monthly-non-fiscal-chart-card">
        {months.length ? <div className="monthly-non-fiscal-chart-list">
            <div className="monthly-income-expense-ratio-year-row">
                <div className="monthly-non-fiscal-chart-month-row">
                    <span className="monthly-non-fiscal-chart-month">{year}</span>
                    <div className="summary-text">
                        <small>Entrate totali &nbsp;</small> <strong>{chartEuro(totalIncome)}</strong>
                    </div>
                </div>
                <div className="monthly-non-fiscal-chart-top">
                    <span>Spese n.f. annuali</span>
                    <small className={moneyTone(totalNonFiscalExpenses)}>{chartEuro(totalNonFiscalExpenses)}</small>
                    <strong>{expenseYearPercentage.toFixed(1)}%</strong>
                </div>
                <span className="monthly-non-fiscal-chart-bar-wrap"
                      aria-label={`${year} spese non fiscali: ${expenseYearPercentage.toFixed(1)}%`}>
          <span
              className={`monthly-non-fiscal-chart-bar monthly-non-fiscal-chart-expense-bar ${nonFiscalExpensePercentTone(totalNonFiscalExpenses, totalIncome)}`}
              style={{width: `${Math.min(expenseYearPercentage, 100)}%`}}/>
        </span>
                <span className="monthly-non-fiscal-chart-bar-wrap"
                      aria-label={`${year} entrate non fiscali: ${incomeYearPercentage.toFixed(1)}%`}>
          <span className="monthly-non-fiscal-chart-bar monthly-non-fiscal-chart-income-bar"
                style={{width: `${Math.min(incomeYearPercentage, 100)}%`}}/>
        </span>
                <div className="monthly-non-fiscal-chart-bottom">
                    <span>Entrate n.f. annuali</span>
                    <small className={moneyTone(totalNonFiscalIncomes)}>{chartEuro(totalNonFiscalIncomes)}</small>
                    <strong>{incomeYearPercentage.toFixed(1)}%</strong>
                </div>
            </div>
            {months.map(month => {
                const incomeTotal = month.totals.incassoTotale;
                const nonFiscalExpense = month.totals.usciteNonFiscali;
                const nonFiscalIncome = month.totals.incassoNonFiscale;
                const expensePercentage = incomeTotal ? (nonFiscalExpense / incomeTotal) * 100 : 0;
                const incomePercentage = incomeTotal ? (nonFiscalIncome / incomeTotal) * 100 : 0;
                const expenseWidth = Math.min(expensePercentage, 100);
                const incomeWidth = Math.min(incomePercentage, 100);
                const expenseTone = nonFiscalExpensePercentTone(nonFiscalExpense, incomeTotal);
                const monthLabel = capitalizedMonthName(month.month);

                return <Link
                    className="monthly-non-fiscal-chart-row"
                    href={periodLink('/expenses', [{year: month.year, month: month.month}], {declared: 'no'})}
                    key={`${month.year}-${month.month}`}
                >
                    <div className="monthly-non-fiscal-chart-month-row">
                        <span className="monthly-non-fiscal-chart-month">{monthLabel}</span>
                        <small>Entrate totali {chartEuro(incomeTotal)}</small>
                    </div>
                    <div className="monthly-non-fiscal-chart-top">
                        <span>Spese n.f.</span>
                        <small className={moneyTone(nonFiscalExpense)}>{chartEuro(nonFiscalExpense)}</small>
                        <strong>{expensePercentage.toFixed(1)}%</strong>
                    </div>
                    <span className="monthly-non-fiscal-chart-bar-wrap"
                          aria-label={`${monthLabel} spese non fiscali: ${expensePercentage.toFixed(1)}%`}>
            <span className={`monthly-non-fiscal-chart-bar monthly-non-fiscal-chart-expense-bar ${expenseTone}`}
                  style={{width: `${expenseWidth}%`}}/>
          </span>
                    <span className="monthly-non-fiscal-chart-bar-wrap"
                          aria-label={`${monthLabel} entrate non fiscali: ${incomePercentage.toFixed(1)}%`}>
            <span className="monthly-non-fiscal-chart-bar monthly-non-fiscal-chart-income-bar"
                  style={{width: `${incomeWidth}%`}}/>
          </span>
                    <div className="monthly-non-fiscal-chart-bottom">
                        <span>Entrate n.f.</span>
                        <small className={moneyTone(nonFiscalIncome)}>{chartEuro(nonFiscalIncome)}</small>
                        <strong>{incomePercentage.toFixed(1)}%</strong>
                    </div>
                </Link>;
            })}
        </div> : <p className="muted">Nessun mese disponibile per l’anno selezionato.</p>}
    </section>;
}

function MonthlyIncomeExpenseRatioChart({
                                            months,
                                            year
                                        }: {
    months: Array<{ year: number; month: number; totals: any }>;
    year: number;
}) {
    const totalIncome = months.reduce((sum, month) => sum + month.totals.incassoTotale, 0);
    const totalExpenses = months.reduce((sum, month) => sum + month.totals.speseTotali, 0);
    const grossMargin = totalIncome - totalExpenses;
    const yearPercentage = totalIncome ? (grossMargin / totalIncome) * 100 : 0;
    const marginBarTone = (margin: number, percentage: number) => {
        if (margin < 0) return 'tone-critical';
        if (margin === 0) return 'money-zero';
        if (percentage < 25) return 'tone-warning';
        return '';
    };
    const marginBarClass = (margin: number, percentage: number) => [
        'monthly-non-fiscal-chart-bar',
        'monthly-income-expense-ratio-chart-bar',
        marginBarTone(margin, percentage),
        percentage <= 0 ? 'is-empty' : ''
    ].filter(Boolean).join(' ');
    const marginBarWidth = (percentage: number) => Math.min(Math.max(percentage, 0), 100);

    return <section className="card monthly-income-expense-ratio-chart-card"
                    aria-labelledby="monthly-income-expense-ratio-chart-title">
        <div className="card-heading-row">
            <div>
                <div className="info-title-row"><h2 id="monthly-income-expense-ratio-chart-title">Margine lordo per mese</h2><InfoHint compactOnly title="Come leggere il riepilogo">Percentuale del margine lordo rispetto alle entrate totali mensili da inizio anno {year}.</InfoHint></div><p className="muted info-hint-desktop-text">Percentuale del margine lordo rispetto alle entrate totali mensili da inizio anno {year}.</p>
            </div>
            {/*<div className="text-right chart-total">*/}
            {/*    <span className="badge">Anno {year}</span>*/}
            {/*</div>*/}
        </div>
        {months.length ? <div className="monthly-non-fiscal-chart-list">
            <div className="monthly-income-expense-ratio-year-row">
                <div className="monthly-non-fiscal-chart-month-row">
                    <span className="monthly-non-fiscal-chart-month">{year}</span>
                    <div className="summary-text">
                        <small>Entrate &nbsp;</small> <strong>{chartEuro(totalIncome)}</strong>
                        &nbsp;&nbsp;&nbsp;&nbsp;
                        <small>Spese &nbsp;</small> <strong>{chartEuro(totalExpenses)}</strong>
                    </div>
                </div>
                <div className="monthly-income-expense-ratio-chart-values">
                    <span>Margine lordo annuale</span>
                    <small className={moneyTone(grossMargin)}>{chartEuro(grossMargin)}</small>
                    <strong className="text-accent">{yearPercentage.toFixed(1)}%</strong>
                </div>
                <span className="monthly-non-fiscal-chart-bar-wrap"
                      aria-label={`${year} margine lordo su entrate: ${yearPercentage.toFixed(1)}%`}>
          <span className={marginBarClass(grossMargin, yearPercentage)}
                style={{width: `${marginBarWidth(yearPercentage)}%`}}/>
        </span>
            </div>
            {months.map(month => {
                const incomeTotal = month.totals.incassoTotale;
                const expenseTotal = month.totals.speseTotali;
                const monthGrossMargin = incomeTotal - expenseTotal;
                const percentage = incomeTotal ? (monthGrossMargin / incomeTotal) * 100 : 0;
                const width = marginBarWidth(percentage);
                const monthLabel = capitalizedMonthName(month.month);

                return <Link
                    className="monthly-income-expense-ratio-chart-row"
                    href={monthReportLink(month.year, month.month)}
                    key={`${month.year}-${month.month}`}>
                    <div className="monthly-non-fiscal-chart-month-row">
                        <span className="monthly-non-fiscal-chart-month">{monthLabel}</span>
                        <small>Entrate {chartEuro(incomeTotal)}</small>
                    </div>
                    <div className="monthly-income-expense-ratio-chart-values">
                        <span>Margine lordo</span>
                        <small className={moneyTone(monthGrossMargin)}>{chartEuro(monthGrossMargin)}</small>
                        <strong>{percentage.toFixed(1)}%</strong>
                    </div>
                    <span className="monthly-non-fiscal-chart-bar-wrap"
                          aria-label={`${monthLabel} margine lordo su entrate: ${percentage.toFixed(1)}%`}>
            <span className={marginBarClass(monthGrossMargin, percentage)} style={{width: `${width}%`}}/>
          </span>
                </Link>;
            })}
        </div> : <p className="muted">Nessun mese disponibile per l’anno selezionato.</p>}
    </section>;
}

function MonthlyFiscalExpenseImpactChart({
                                             months,
                                             year
                                         }: {
    months: Array<{ year: number; month: number; totals: any }>;
    year: number;
}) {
    const totalFiscalIncome = months.reduce((sum, month) => sum + month.totals.incassoFiscale, 0);
    const totalFiscalExpenses = months.reduce((sum, month) => sum + month.totals.usciteFiscali, 0);
    const annualPercentage = totalFiscalIncome ? (totalFiscalExpenses / totalFiscalIncome) * 100 : 0;
    const impactBarClass = (expenses: number, income: number) => [
        'monthly-non-fiscal-chart-bar',
        'monthly-fiscal-expense-impact-chart-bar',
        nonFiscalExpensePercentTone(expenses, income),
        expenses <= 0 ? 'is-empty' : ''
    ].filter(Boolean).join(' ');
    const barWidth = (percentage: number) => Math.min(Math.max(percentage, 0), 100);

    return <section className="monthly-income-expense-ratio-chart-card monthly-fiscal-expense-impact-chart-card">
        {months.length ? <div className="monthly-non-fiscal-chart-list">
            <div className="monthly-income-expense-ratio-year-row">
                <div className="monthly-non-fiscal-chart-month-row">
                    <span className="monthly-non-fiscal-chart-month">{year}</span>
                    <div className="summary-text">
                        <small>Entrate fiscali &nbsp;</small> <strong>{chartEuro(totalFiscalIncome)}</strong>
                    </div>
                </div>
                <div className="monthly-income-expense-ratio-chart-values">
                    <span>Spese fiscali annuali</span>
                    <small className={moneyTone(totalFiscalExpenses)}>{chartEuro(totalFiscalExpenses)}</small>
                    <strong>{annualPercentage.toFixed(1)}%</strong>
                </div>
                <span className="monthly-non-fiscal-chart-bar-wrap"
                      aria-label={`${year} spese fiscali: ${annualPercentage.toFixed(1)}% delle entrate fiscali`}>
          <span className={impactBarClass(totalFiscalExpenses, totalFiscalIncome)}
                style={{width: `${barWidth(annualPercentage)}%`}}/>
        </span>
            </div>
            {months.map(month => {
                const fiscalIncome = month.totals.incassoFiscale;
                const fiscalExpenses = month.totals.usciteFiscali;
                const percentage = fiscalIncome ? (fiscalExpenses / fiscalIncome) * 100 : 0;
                const monthLabel = capitalizedMonthName(month.month);

                return <Link
                    className="monthly-income-expense-ratio-chart-row"
                    href={periodLink('/expenses', [{year: month.year, month: month.month}], {declared: 'yes'})}
                    key={`${month.year}-${month.month}`}
                >
                    <div className="monthly-non-fiscal-chart-month-row">
                        <span className="monthly-non-fiscal-chart-month">{monthLabel}</span>
                        <small>Entrate fiscali {chartEuro(fiscalIncome)}</small>
                    </div>
                    <div className="monthly-income-expense-ratio-chart-values">
                        <span>Spese fiscali</span>
                        <small className={moneyTone(fiscalExpenses)}>{chartEuro(fiscalExpenses)}</small>
                        <strong>{percentage.toFixed(1)}%</strong>
                    </div>
                    <span className="monthly-non-fiscal-chart-bar-wrap"
                          aria-label={`${monthLabel} spese fiscali: ${percentage.toFixed(1)}% delle entrate fiscali`}>
            <span className={impactBarClass(fiscalExpenses, fiscalIncome)} style={{width: `${barWidth(percentage)}%`}}/>
          </span>
                </Link>;
            })}
        </div> : <p className="muted">Nessun mese disponibile per l’anno selezionato.</p>}
    </section>;
}

function MonthlyVatRatioChart({months, year}: {
    months: Array<{ year: number; month: number; totals: any }>;
    year: number;
}) {
    const totalIncome = months.reduce((sum, month) => sum + month.totals.incassoTotale, 0);
    const totalGeneratedVat = months.reduce((sum, month) => sum + month.totals.ivaGenerataIncassi, 0);
    const totalPaidVat = months.reduce((sum, month) => sum + month.totals.ivaVersataSpese, 0);
    const percentage = (value: number, income: number) => income ? (value / Math.abs(income)) * 100 : 0;
    const barWidth = (value: number, income: number) => `${Math.min(Math.max(percentage(value, income), 0), 100)}%`;
    const totalGeneratedPercentage = percentage(totalGeneratedVat, totalIncome);
    const totalPaidPercentage = percentage(totalPaidVat, totalIncome);

    return <section className="monthly-vat-ratio-chart-card">
        {months.length ? <div className="monthly-non-fiscal-chart-list">
            <div className="monthly-income-expense-ratio-year-row">
                <div className="monthly-non-fiscal-chart-month-row">
                    <span className="monthly-non-fiscal-chart-month">{year}</span>
                    <small>Entrate totali {chartEuro(totalIncome)}</small>
                </div>
                <div className="monthly-income-expense-ratio-chart-values">
                    <span>IVA generata</span><small>{chartEuro(totalGeneratedVat)}</small>
                    <strong>{totalGeneratedPercentage.toFixed(1)}%</strong>
                </div>
                <span className="monthly-non-fiscal-chart-bar-wrap" aria-label={`${year} IVA generata: ${totalGeneratedPercentage.toFixed(1)}% delle entrate totali`}>
                    <span className="monthly-non-fiscal-chart-bar monthly-vat-generated-bar" style={{width: barWidth(totalGeneratedVat, totalIncome)}}/>
                </span>
                <span className="monthly-non-fiscal-chart-bar-wrap" aria-label={`${year} IVA versata: ${totalPaidPercentage.toFixed(1)}% delle entrate totali`}>
                    <span className="monthly-non-fiscal-chart-bar monthly-vat-paid-bar" style={{width: barWidth(totalPaidVat, totalIncome)}}/>
                </span>
                <div className="monthly-income-expense-ratio-chart-values">
                    <span>IVA versata</span><small>{chartEuro(totalPaidVat)}</small>
                    <strong>{totalPaidPercentage.toFixed(1)}%</strong>
                </div>
            </div>
            {months.map(month => {
                const income = month.totals.incassoTotale;
                const generatedVat = month.totals.ivaGenerataIncassi;
                const paidVat = month.totals.ivaVersataSpese;
                const generatedPercentage = percentage(generatedVat, income);
                const paidPercentage = percentage(paidVat, income);
                const monthLabel = capitalizedMonthName(month.month);
                return <Link className="monthly-income-expense-ratio-chart-row"
                             href={monthReportLink(month.year, month.month)} key={`${month.year}-${month.month}`}>
                    <div className="monthly-non-fiscal-chart-month-row">
                        <span className="monthly-non-fiscal-chart-month">{monthLabel}</span>
                        <small>Entrate totali {chartEuro(income)}</small>
                    </div>
                    <div className="monthly-income-expense-ratio-chart-values">
                        <span>IVA generata</span><small>{chartEuro(generatedVat)}</small>
                        <strong>{generatedPercentage.toFixed(1)}%</strong>
                    </div>
                    <span className="monthly-non-fiscal-chart-bar-wrap" aria-label={`${monthLabel} IVA generata: ${generatedPercentage.toFixed(1)}% delle entrate totali`}>
                        <span className="monthly-non-fiscal-chart-bar monthly-vat-generated-bar" style={{width: barWidth(generatedVat, income)}}/>
                    </span>
                    <span className="monthly-non-fiscal-chart-bar-wrap" aria-label={`${monthLabel} IVA versata: ${paidPercentage.toFixed(1)}% delle entrate totali`}>
                        <span className="monthly-non-fiscal-chart-bar monthly-vat-paid-bar" style={{width: barWidth(paidVat, income)}}/>
                    </span>
                    <div className="monthly-income-expense-ratio-chart-values">
                        <span>IVA versata</span><small>{chartEuro(paidVat)}</small>
                        <strong>{paidPercentage.toFixed(1)}%</strong>
                    </div>
                </Link>;
            })}
        </div> : <p className="muted">Nessun mese disponibile per l’anno selezionato.</p>}
    </section>;
}

function MonthlyNetFiscalProfitRatioChart({months, year}: {
    months: Array<{ year: number; month: number; totals: any }>;
    year: number;
}) {
    const totalNetProfit = months.reduce((sum, month) => sum + month.totals.utileNetto, 0);
    const totalFiscalProfit = months.reduce((sum, month) => sum + month.totals.utileFiscale, 0);
    const totalGrossMargin = months.reduce((sum, month) => sum + month.totals.utileLordo, 0);
    const totalIncome = months.reduce((sum, month) => sum + month.totals.incassoTotale, 0);
    const incomeRatioLabel = (value: number, income: number) => {
        if (!income) return value ? 'n.d.' : '0.0%';
        return `${((value / Math.abs(income)) * 100).toFixed(1)}%`;
    };
    const profitBarClass = (value: number, kind: 'net' | 'fiscal') => [
        'monthly-non-fiscal-chart-bar',
        'monthly-profit-ratio-chart-bar',
        `monthly-profit-ratio-chart-${kind}-bar`,
        value < 0 ? 'tone-critical' : '',
        value === 0 ? 'money-zero' : ''
    ].filter(Boolean).join(' ');
    const profitBarStyle = (value: number, income: number) => {
        if (!income || value === 0) return {left: '25%', width: '0%'};
        const availableWidth = value < 0 ? 25 : 75;
        const width = Math.min(Math.max((Math.abs(value) / Math.abs(income)) * availableWidth, 2), availableWidth);
        return {
            left: value < 0 ? `${25 - width}%` : '25%',
            width: `${width}%`
        };
    };
    const grossMarginPercentage = (grossMargin: number, income: number) => income ? (grossMargin / income) * 100 : 0;
    const grossMarginBarClass = (grossMargin: number, income: number) => {
        const percentage = grossMarginPercentage(grossMargin, income);
        return [
            'monthly-non-fiscal-chart-bar',
            'monthly-income-expense-ratio-chart-bar',
            'monthly-profit-ratio-chart-bar',
            'monthly-profit-ratio-gross-margin-bar',
            grossMargin < 0 ? 'tone-critical' : '',
            grossMargin === 0 ? 'money-zero' : '',
            grossMargin > 0 && percentage < 25 ? 'tone-warning' : '',
            grossMargin === 0 ? 'is-empty' : ''
        ].filter(Boolean).join(' ');
    };
    const grossMarginBarStyle = (grossMargin: number, income: number) => {
        if (!income || grossMargin === 0) return {left: '25%', width: '0%'};
        const availableWidth = grossMargin < 0 ? 25 : 75;
        const width = Math.min(Math.max((Math.abs(grossMargin) / Math.abs(income)) * availableWidth, 2), availableWidth);
        return {
            left: grossMargin < 0 ? `${25 - width}%` : '25%',
            width: `${width}%`
        };
    };
    const totalGrossMarginPercentage = grossMarginPercentage(totalGrossMargin, totalIncome);

    return <section className="monthly-profit-ratio-chart-card">
        {months.length ? <div className="monthly-non-fiscal-chart-list">
            <div className="monthly-income-expense-ratio-year-row monthly-profit-ratio-year-row">
                <div className="monthly-non-fiscal-chart-month-row">
                    <div className="summary-text flex align-end flex-grow">
                        <span className="monthly-non-fiscal-chart-month flex-grow">{year}</span>
                        {/*<small className="">Margine lordo &nbsp;</small>*/}
                        {/*<strong className={moneyTone(totalGrossMargin)}>{chartEuro(totalGrossMargin)}</strong>*/}
                    </div>
                    {/*<div className="summary-text flex align-end">*/}
                    {/*    <div>*/}
                    {/*        <small>Netto &nbsp;</small>*/}
                    {/*        <strong className={moneyTone(totalNetProfit)}>{chartEuro(totalNetProfit)}</strong>*/}
                    {/*        &nbsp;&nbsp;&nbsp;&nbsp;*/}
                    {/*        <small>Fiscale &nbsp;</small>*/}
                    {/*        <strong className={moneyTone(totalFiscalProfit)}>{chartEuro(totalFiscalProfit)}</strong>*/}
                    {/*    </div>*/}
                    {/*</div>*/}
                </div>

                <div className="monthly-income-expense-ratio-chart-values monthly-profit-ratio-gross-margin-values">
                    <span>Margine Lordo</span>
                    <strong className={moneyTone(totalGrossMargin)}>{chartEuro(totalGrossMargin)}</strong>
                    <strong className="text-accent">{totalGrossMarginPercentage.toFixed(1)}%</strong>
                </div>
                <div className="monthly-profit-ratio-bar-stack" aria-label={`${year} margine lordo ${chartEuro(totalGrossMargin)} su entrate di ${chartEuro(totalIncome)}, utile netto ${chartEuro(totalNetProfit)}, utile fiscale ${chartEuro(totalFiscalProfit)}`}>
                  <span className="monthly-non-fiscal-chart-bar-wrap monthly-profit-ratio-bar-wrap" aria-label={`${year} margine lordo: ${totalGrossMarginPercentage.toFixed(1)}% delle entrate`}>
                    <span className={grossMarginBarClass(totalGrossMargin, totalIncome)} style={grossMarginBarStyle(totalGrossMargin, totalIncome)}/>
                  </span>
                    <br/>
                    <div className="monthly-income-expense-ratio-chart-values">
                        <span>Margine Netto</span>
                        <div>
                            <strong className={moneyTone(totalNetProfit)}>{chartEuro(totalNetProfit)}</strong>
                        </div>
                        <div>
                            <strong className="text-accent">{incomeRatioLabel(totalNetProfit, totalIncome)}</strong>
                        </div>
                    </div>
                    <span className="monthly-non-fiscal-chart-bar-wrap monthly-profit-ratio-bar-wrap">
                    <span className={profitBarClass(totalNetProfit, 'net')} style={profitBarStyle(totalNetProfit, totalIncome)}/>
                  </span>
                    <span className="monthly-non-fiscal-chart-bar-wrap monthly-profit-ratio-bar-wrap">
                    <span className={profitBarClass(totalFiscalProfit, 'fiscal')} style={profitBarStyle(totalFiscalProfit, totalIncome)}/>
                  </span>

                    <div className="monthly-income-expense-ratio-chart-values">
                        <span>Utile Fiscale</span>
                        <div>
                            <strong className={moneyTone(totalFiscalProfit)}>{chartEuro(totalFiscalProfit)}</strong>
                        </div>
                        <div>
                            <strong className="text-accent">{incomeRatioLabel(totalFiscalProfit, totalIncome)}</strong>
                        </div>
                    </div>
                </div>
            </div>
            {months.map(month => {
                const netProfit = month.totals.utileNetto;
                const fiscalProfit = month.totals.utileFiscale;
                const grossMargin = month.totals.utileLordo;
                const income = month.totals.incassoTotale;
                const grossPercentage = grossMarginPercentage(grossMargin, income);
                const monthLabel = capitalizedMonthName(month.month);

                return <Link
                    className="monthly-income-expense-ratio-chart-row monthly-profit-ratio-chart-row"
                    href={monthReportLink(month.year, month.month)}
                    key={`${month.year}-${month.month}`}>
                    <div className="monthly-non-fiscal-chart-month-row">
                        <span className="monthly-non-fiscal-chart-month">{monthLabel}</span>
                        <small>Entrate {chartEuro(income)}</small>
                    </div>
                    <div className="monthly-income-expense-ratio-chart-values monthly-profit-ratio-gross-margin-values">
                        <span>Margine lordo</span>
                        <small className={moneyTone(grossMargin)}>{chartEuro(grossMargin)}</small>
                        <strong>{grossPercentage.toFixed(1)}%</strong>
                    </div>
                    <span className="monthly-non-fiscal-chart-bar-wrap monthly-profit-ratio-bar-wrap"
                          aria-label={`${monthLabel} margine lordo: ${grossPercentage.toFixed(1)}% delle entrate`}>
            <span className={grossMarginBarClass(grossMargin, income)}
                  style={grossMarginBarStyle(grossMargin, income)}/>
          </span>
                    <div className="monthly-income-expense-ratio-chart-values">
                        <span>Utile netto</span>
                        <small className={moneyTone(netProfit)}>{chartEuro(netProfit)}</small>
                        <strong>{incomeRatioLabel(netProfit, income)}</strong>
                    </div>
                    <span className="monthly-non-fiscal-chart-bar-wrap monthly-profit-ratio-bar-wrap"
                          aria-label={`${monthLabel} utile netto: ${chartEuro(netProfit)} su entrate di ${chartEuro(income)}`}>
            <span className={profitBarClass(netProfit, 'net')} style={profitBarStyle(netProfit, income)}/>
          </span>

                    <span className="monthly-non-fiscal-chart-bar-wrap monthly-profit-ratio-bar-wrap"
                          aria-label={`${monthLabel} utile fiscale: ${chartEuro(fiscalProfit)} su entrate di ${chartEuro(income)}`}>
            <span className={profitBarClass(fiscalProfit, 'fiscal')} style={profitBarStyle(fiscalProfit, income)}/>
          </span>
                    <div className="monthly-income-expense-ratio-chart-values">
                        <span>Utile fiscale</span>
                        <small className={moneyTone(fiscalProfit)}>{chartEuro(fiscalProfit)}</small>
                        <strong>{incomeRatioLabel(fiscalProfit, income)}</strong>
                    </div>

                </Link>;
            })}
        </div> : <p className="muted">Nessun mese disponibile per l’anno selezionato.</p>}
    </section>;
}

type DashboardMonth = {
    year: number;
    month: number;
    totals: any;
};

function ProfitabilityTrendChart({months, year}: { months: DashboardMonth[]; year: number }) {
    const ratio = (value: number, income: number) => income ? (value / Math.abs(income)) * 100 : 0;
    const series = [
        {label: 'Margine lordo', key: 'utileLordo', className: 'is-gross'},
        {label: 'Utile netto', key: 'utileNetto', className: 'is-net'},
        {label: 'Utile fiscale', key: 'utileFiscale', className: 'is-fiscal'}
    ] as const;
    const percentages = months.flatMap(month => series.map(item => ratio(month.totals[item.key], month.totals.incassoTotale)));
    const minValue = Math.min(0, ...percentages);
    const maxValue = Math.max(10, ...percentages);
    const range = Math.max(maxValue - minValue, 1);
    const width = 960;
    const height = 280;
    const left = 42;
    const right = 18;
    const top = 24;
    const bottom = 48;
    const chartWidth = width - left - right;
    const chartHeight = height - top - bottom;
    const x = (index: number) => left + (chartWidth * index / Math.max(months.length - 1, 1));
    const y = (value: number) => top + ((maxValue - value) / range) * chartHeight;

    return <section className="card dashboard-insight-card full">
        <div className="card-heading-row">
            <div>
                <div className="info-title-row"><h2>Marginalità per mese</h2><InfoHint compactOnly title="Come leggere il riepilogo">Percentuale rispetto alle entrate mensili nell’anno {year}.</InfoHint></div><p className="muted info-hint-desktop-text">Percentuale rispetto alle entrate mensili nell’anno {year}.</p>
            </div>
            <div className="dashboard-chart-legend">
                {series.map(item =>
                    <span key={item.key}><i className={`legend-line ${item.className}`}/>{item.label}</span>)}
            </div>
        </div>
        {months.length ? <div className="dashboard-svg-chart-scroll">
            <svg className="dashboard-profitability-chart" viewBox={`0 0 ${width} ${height}`} role="img"
                 aria-label={`Marginalità mensile ${year}`}>
                {[minValue, 0, maxValue / 2, maxValue].filter((value, index, all) => all.indexOf(value) === index).map(value =>
                    <g key={value}>
                        <line className={value === 0 ? 'dashboard-chart-zero-line' : 'dashboard-chart-grid-line'}
                              x1={left} y1={y(value)} x2={width - right} y2={y(value)}/>
                        <text className="dashboard-chart-axis-label" x={left - 8} y={y(value) + 4} textAnchor="end">{value.toFixed(0)}%</text>
                    </g>
                )}
                {series.map(item => <polyline key={item.key} className={`dashboard-margin-line ${item.className}`}
                                              points={months.map((month, index) => `${x(index)},${y(ratio(month.totals[item.key], month.totals.incassoTotale))}`).join(' ')}/>)}
                {months.map((month, index) => <text key={month.month} className="dashboard-chart-month-label"
                                                    x={x(index)} y={height - 20} textAnchor="middle">
                    {capitalizedMonthName(month.month).slice(0, 3)}
                </text>)}
            </svg>
        </div> : <p className="muted">Nessun dato di marginalità disponibile.</p>}
    </section>;
}

type CashScheduleItem = { month: number; incoming: number; outgoing: number; overdue: number };

function CashScheduleChart({items, year}: { items: CashScheduleItem[]; year: number }) {
    const t = useTranslations('analytics');
    const locale = useLocale();
    const maxValue = Math.max(...items.flatMap(item => [item.incoming, item.outgoing, item.overdue]), 1);
    return <section id="scadenze" className="card dashboard-insight-card dashboard-anchor-section">
        <div className="card-heading-row">
            <div>
                <div className="info-title-row"><h2>{t('collectionAndPaymentSchedule')}</h2><InfoHint compactOnly title={t('howToReadThisSummary')}>{t('outstandingTransactionsGroupedByExpectedDate')} {year}.</InfoHint></div><p className="muted info-hint-desktop-text">{t('outstandingTransactionsGroupedByExpectedDate')} {year}.</p>
            </div>
            <div className="dashboard-chart-legend">
                <span><i className="legend-income"/>{t('receivable')}</span>
                <span><i className="legend-expense"/>{t('payable')}</span>
                <span><i className="legend-overdue"/>{t('overdue')}</span>
            </div>
        </div>
        {items.some(item => item.incoming || item.outgoing) ? <div className="cash-schedule-list">
            {items.map(item => <div className="cash-schedule-row" key={item.month}>
                <strong>{capitalizedMonthName(item.month, locale).slice(0, 3)}</strong>
                <div className="cash-schedule-bars">
                    <span aria-label={t('monthReceivable', {v0: capitalizedMonthName(item.month, locale), v1: chartEuro(item.incoming, locale)})}>
                        <i className="cash-schedule-income" style={{width: `${item.incoming / maxValue * 100}%`}}/>
                    </span>
                    <span aria-label={t('monthPayable', {v0: capitalizedMonthName(item.month, locale), v1: chartEuro(item.outgoing, locale)})}>
                        <i className="cash-schedule-expense" style={{width: `${item.outgoing / maxValue * 100}%`}}/>
                        {item.overdue ?
                            <i className="cash-schedule-overdue" style={{width: `${item.overdue / maxValue * 100}%`}}/> : null}
                    </span>
                </div>
                <div className="cash-schedule-values">
                    <span>{chartEuro(item.incoming, locale)}</span>
                    <span>{chartEuro(item.outgoing, locale)}</span>
                </div>
            </div>)}
        </div> : <p className="muted">{t('noOutstandingCollectionsOrPaymentsDue')} {year}.</p>}
    </section>;
}

function VatSituationCard({months, year, checks}: { months: DashboardMonth[]; year: number; checks: Awaited<ReturnType<typeof dashboardVatChecks>> }) {
    const t = useTranslations('analytics');
    const locale = useLocale();
    const reviews = checks.filter(check => check.changed);
    const quarters = [0, 1, 2, 3].map(index => {
        const quarterMonths = months.filter(month => Math.floor((month.month - 1) / 3) === index);
        // A reconciled quarter uses the same fiscal basis as Report → IVA.
        const check = quarterMonths.length === 3 ? checks.find(c => c.year === year && c.quarter === index + 1) : undefined;
        const generated = check?.generated ?? quarterMonths.reduce((sum, month) => sum + month.totals.ivaGenerataIncassi, 0);
        const deductible = check?.deductible ?? quarterMonths.reduce((sum, month) => sum + month.totals.ivaDetraibileSpese, 0);
        const settled = quarterMonths.reduce((sum, month) => sum + month.totals.ivaSaldoVersato, 0);
        const adjustment = quarterMonths.reduce((sum, month) => sum + month.totals.rettificaIva, 0);
        return {index, generated, deductible, settled, adjustment, balance: vatBalance(generated, deductible, settled, adjustment)};
    });
    let runningBalance = 0;
    const rows = quarters.map(quarter => ({...quarter, progressive: runningBalance += quarter.balance}));
    const generated = rows.reduce((sum, quarter) => sum + quarter.generated, 0);
    const deductible = rows.reduce((sum, quarter) => sum + quarter.deductible, 0);
    const settled = rows.reduce((sum, quarter) => sum + quarter.settled, 0);
    const adjustment = rows.reduce((sum, row) => sum + vatCents(row.adjustment), 0) / 100;
    const balance = rows.reduce((sum, row) => sum + vatCents(row.balance), 0) / 100;
    const fiscalIncome = months.reduce((sum, month) => sum + month.totals.incassoFiscale, 0);
    const effectiveRate = fiscalIncome ? generated / fiscalIncome * 100 : 0;
    const maxValue = Math.max(...rows.flatMap(row => [row.generated, row.deductible, row.settled]), 1);

    return <section id="iva" className="card dashboard-insight-card vat-situation-card dashboard-anchor-section">
        <div className="card-heading-row">
            <div>
                <div className="info-title-row"><h2>{t('vatPosition')}</h2><InfoHint compactOnly title={t('howToReadThisSummary')}>{t('estimateBasedOnTaxTransactionsRecorded')} {year}.</InfoHint></div><p className="muted info-hint-desktop-text">{t('estimateBasedOnTaxTransactionsRecorded')} {year}.</p>
            </div>
            <div><span className={`vat-balance-badge ${balance > 0 ? 'is-debit' : balance < 0 ? 'is-credit' : ''}`}>
                {balance > 0 ? t('debitBalance') : balance < 0 ? t('credit') : t('balanced')}
            </span></div>
        </div>
        {reviews.length > 0 && <div className="vat-alert">
            <strong>{t('vatAdjustmentsToReview')}</strong>
            {reviews.map(q => <Link key={q.year + '-' + q.quarter} href={`/months/${q.year}/${q.quarter * 3}?mode=vat&period=quarter&includeCurrentMonth=1#rettifica-${q.quarter}`}>
                {t('quarterNumber', {v0: q.quarter})} {q.year} {t('review')}
            </Link>)}
        </div>}
        {checks.some(check => check.year === year && check.quarter * 3 <= months.length) &&
            <p className="muted">{t('forReconciledQuartersTheBalanceUses')}</p>}
        <div className="vat-kpi-grid">
            <div><span>{t('outputVat')}</span><strong>{euro(generated, locale)}</strong></div>
            <div><span>{t('deductibleVat')}</span><strong>{euro(deductible, locale)}</strong></div>
            <div><span>{t('vatAlreadyPaid')}</span><strong>{euro(settled, locale)}</strong></div>
            {adjustment !== 0 && <div><span>{t('vatAdjustments')}</span><strong>{euro(adjustment, locale)}</strong></div>}
            <div className="is-primary"><span>{t('estimatedVatBalance')}</span><strong>{euro(balance, locale)}</strong></div>
            <div><span>{t('shareOfTaxableSales')}</span><strong>{effectiveRate.toFixed(1)}%</strong></div>
        </div>
        <div className="vat-quarter-chart">
            {rows.map(row => <div className="vat-quarter-column" key={row.index}>
                <div className="vat-quarter-bars">
                    <i className="vat-generated-column" style={{height: `${row.generated / maxValue * 100}%`}}>
                        <span>{chartEuro(row.generated, locale)}</span>
                    </i>
                    <i className="vat-deductible-column" style={{height: `${row.deductible / maxValue * 100}%`}}>
                        <span>{chartEuro(row.deductible, locale)}</span>
                    </i>
                    <i className="vat-settled-column" style={{height: `${row.settled / maxValue * 100}%`}}>
                        <span>{chartEuro(row.settled, locale)}</span>
                    </i>
                </div>
                <strong>{t('quarterShort', {v0: row.index + 1})}</strong>
                {row.adjustment !== 0 && <small>{t('adjustment')} {euro(row.adjustment, locale)}</small>}
                <small className={moneyTone(row.balance)}>{t('balance')} {euro(row.balance, locale)}</small>
            </div>)}
        </div>
        <div className="dashboard-chart-legend vat-chart-legend">
            <span><i className="legend-vat-generated"/>{t('outputVat')}</span>
            <span><i className="legend-vat-deductible"/>{t('deductibleVat')}</span>
            <span><i className="legend-vat-settled"/>{t('vatAlreadyPaid')}</span>
        </div>
        <Link className="btn btn-lg btn-ghost mt-12" href={`/months/${year}/1?mode=vat&period=year&returnTo=${encodeURIComponent('/')}#iva`}>{t('vatPositionInReports')} <span className="btn-icon" aria-hidden="true">→</span></Link>
    </section>;
}

function IncomeExpenseBreakdownChart({
                                         totals,
                                         periods
                                     }: {
    totals: any;
    periods: Array<{ year: number; month: number }>;
}) {
    const items = [
        {
            label: 'Entrate fiscali',
            value: totals.incassoFiscale,
            href: periodLink('/incomes', periods, {fiscal: 'yes'}),
            tone: 'income-fiscal'
        },
        {
            label: 'Entrate non fiscali',
            value: totals.incassoNonFiscale,
            href: periodLink('/incomes', periods, {fiscal: 'no'}),
            tone: 'income-non-fiscal'
        },
        {
            label: 'Spese fiscali',
            value: totals.usciteFiscali,
            href: periodLink('/expenses', periods, {declared: 'yes'}),
            tone: 'expense-fiscal'
        },
        {
            label: 'Spese non fiscali',
            value: totals.usciteNonFiscali,
            href: periodLink('/expenses', periods, {declared: 'no'}),
            tone: 'expense-non-fiscal'
        }
    ];
    const max = Math.max(...items.map(item => item.value), 0);
    const total = items.reduce((sum, item) => sum + item.value, 0);

    return <section className="card income-expense-chart-card" aria-labelledby="income-expense-chart-title">
        <div className="card-heading-row">
            <div className="card-title-wrap">
                <div className="info-title-row"><h2 id="income-expense-chart-title">Grafico entrate / spese</h2><InfoHint compactOnly title="Come leggere il riepilogo">Ripartizione fiscale e non fiscale anno {periods[0]?.year ?? ''}.</InfoHint></div><p className="muted info-hint-desktop-text">Ripartizione fiscale e non fiscale anno {periods[0]?.year ?? ''}.</p>
            </div>
            <div>
                <span className="badge">Totale {chartEuro(total)}</span>
            </div>
        </div>
        <div className="income-expense-chart-list">
            {items.map(item => {
                const percentage = total ? (item.value / total) * 100 : 0;
                const width = max ? Math.max((item.value / max) * 100, item.value > 0 ? 4 : 0) : 0;

                return <Link className="income-expense-chart-row" href={item.href} key={item.label}>
                    <span className={`income-expense-chart-marker ${item.tone}`} aria-hidden="true"/>
                    <span className="income-expense-chart-label">
            <span>{item.label}</span>
            <span className="income-expense-chart-value">
              <strong className={moneyTone(item.value)}>{chartEuro(item.value)}</strong>
              <small>{percentage.toFixed(1)}%</small>
            </span>
          </span>
                    <span className="income-expense-chart-bar-wrap"
                          aria-label={`${item.label}: ${chartEuro(item.value)}`}>
            <span className={`income-expense-chart-bar ${item.tone}`} style={{width: `${width}%`}}/>
          </span>

                    <span className="income-expense-chart-value income-expense-chart-value-inline">
            <strong className={moneyTone(item.value)}>{chartEuro(item.value)}</strong>
            <small>{percentage.toFixed(1)}%</small>
          </span>
                </Link>;
            })}
        </div>
    </section>;
}

export default async function Dashboard({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const t = await getTranslations('analytics');
    const locale = await getLocale();
    const current = await requireWorkspace('/');
    const params = (await searchParams) ?? {};
    const now = new Date();
    const currentPeriod = yearMonthInTimeZone(current.company.timeZone, now);
    const currentYear = currentPeriod.year;
    const currentMonth = currentPeriod.month;
    const currentQuarterIndex = Math.floor((currentMonth - 1) / 3);
    const overviewMonthValue = Array.isArray(params.overviewMonth) ? params.overviewMonth[0] : params.overviewMonth;
    const overviewQuarterValue = Array.isArray(params.overviewQuarter) ? params.overviewQuarter[0] : params.overviewQuarter;
    const legacyTrendMonthValue = Array.isArray(params.trendMonth) ? params.trendMonth[0] : params.trendMonth;
    const legacyTrendQuarterValue = Array.isArray(params.trendQuarter) ? params.trendQuarter[0] : params.trendQuarter;
    const legacyFiscalMonthValue = Array.isArray(params.fiscalMonth) ? params.fiscalMonth[0] : params.fiscalMonth;
    const legacyFiscalQuarterValue = Array.isArray(params.fiscalQuarter) ? params.fiscalQuarter[0] : params.fiscalQuarter;
    const trendMonthValue = overviewMonthValue ?? legacyTrendMonthValue ?? legacyFiscalMonthValue;
    const trendQuarterValue = overviewQuarterValue ?? legacyTrendQuarterValue ?? legacyFiscalQuarterValue;
    const fiscalMonthValue = trendMonthValue;
    const fiscalQuarterValue = trendQuarterValue;
    const annualYearValue = Array.isArray(params.annualYear) ? params.annualYear[0] : params.annualYear;
    const annualYear = parseYearSelection(annualYearValue, accountingYear(current, now));
    const defaultCompletedMonth = annualYear < currentYear
        ? {year: annualYear, month: 12}
        : annualYear === currentYear && currentMonth === 1
            ? {year: currentYear - 1, month: 12}
            : {year: annualYear, month: annualYear === currentYear ? currentMonth - 1 : 1};
    const defaultCompletedQuarter = annualYear < currentYear
        ? {year: annualYear, quarterIndex: 3}
        : annualYear === currentYear && currentQuarterIndex === 0
            ? {year: currentYear - 1, quarterIndex: 3}
            : {year: annualYear, quarterIndex: annualYear === currentYear ? currentQuarterIndex - 1 : 0};
    const rawSelectedTrendMonth = parseMonthSelection(trendMonthValue, defaultCompletedMonth.year, defaultCompletedMonth.month);
    const rawSelectedTrendQuarter = parseQuarterSelection(trendQuarterValue, defaultCompletedQuarter.year, defaultCompletedQuarter.quarterIndex);
    const rawSelectedMonth = parseMonthSelection(fiscalMonthValue, defaultCompletedMonth.year, defaultCompletedMonth.month);
    const rawSelectedQuarter = parseQuarterSelection(fiscalQuarterValue, defaultCompletedQuarter.year, defaultCompletedQuarter.quarterIndex);
    const selectedTrendMonth = trendMonthValue ? {...rawSelectedTrendMonth, year: annualYear} : rawSelectedTrendMonth;
    const selectedTrendQuarter = trendQuarterValue ? {
        ...rawSelectedTrendQuarter,
        year: annualYear
    } : rawSelectedTrendQuarter;
    const selectedMonth = fiscalMonthValue ? {...rawSelectedMonth, year: annualYear} : rawSelectedMonth;
    const selectedQuarter = fiscalQuarterValue ? {...rawSelectedQuarter, year: annualYear} : rawSelectedQuarter;
    const reportYear = annualYear;
    const trendQuarterPeriods = fiscalQuarterMonthsByIndex(selectedTrendQuarter.year, selectedTrendQuarter.quarterIndex);
    const scheduleFrom = new Date(Date.UTC(annualYear, 0, 1));
    const scheduleTo = new Date(Date.UTC(annualYear + 1, 0, 1));
    const [vatChecks, report, monthlyTrendTotals, quarterlyTrendTotals, expenseCategories, banks, paymentMethods, suppliers, pendingIncomes, pendingExpenses, salesChannels, customers, dataYears] = await Promise.all([
        dashboardVatChecks({workspaceId: current.workspace.id, companyId: current.company.id}),
        getAccountingDashboardReport(reportYear, now, selectedMonth, selectedQuarter, annualYear, current.workspace.id, current.company.id, current.company.timeZone),
        getDashboardCashMonthSummary(selectedTrendMonth.year, selectedTrendMonth.month, current.workspace.id, current.company.id, current.company.timeZone),
        getDashboardCashPeriodSummary(trendQuarterPeriods, current.workspace.id, current.company.id, current.company.timeZone),
        prisma.expenseCategory.findMany({where: {workspaceId: current.workspace.id}, orderBy: {id: 'asc'}}),
        prisma.bank.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.paymentMethod.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.supplier.findMany({
            where: {workspaceId: current.workspace.id},
            orderBy: {businessName: 'asc'},
            take: 100
        }),
        prisma.income.findMany({
            where: {
                workspaceId: current.workspace.id,
                companyId: current.company.id,
                isCredited: false,
                dueDate: {gte: scheduleFrom, lt: scheduleTo}
            },
            select: {amount: true, dueDate: true, credits: {select: {amount: true}}}
        }),
        prisma.expense.findMany({
            where: {
                workspaceId: current.workspace.id,
                companyId: current.company.id,
                isComplete: false,
                dueDate: {gte: scheduleFrom, lt: scheduleTo}
            },
            select: {
                amount: true,
                dueDate: true,
                payments: {select: {amount: true}}
            }
        }),
        prisma.incomeSalesChannel.findMany({where: {workspaceId: current.workspace.id}, orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]}),
        prisma.customer.findMany({where: {workspaceId: current.workspace.id}, orderBy: {businessName: 'asc'}}),
        getReportDataYears(current.workspace.id, current.company.id, currentYear, current.company.timeZone)
    ]);
    const orderedExpenseCategories = orderExpenseCategories(expenseCategories);
    const orderedBanks = orderBanks(banks);
    const expensePaymentMethods = orderPaymentMethods(paymentMethods, 'EXPENSE');
    const fiscalMonth = report.currentFiscalMonth.periods[0];
    const trendExpensesHref = dateRangeLink('/expenses', selectedTrendMonth.year, selectedTrendMonth.month);
    const trendUnpaidExpensesHref = dateRangeLink('/expenses', selectedTrendMonth.year, selectedTrendMonth.month, {paymentStatus: 'not_complete'});
    const trendOverdueExpensesHref = dateRangeLink('/expenses', selectedTrendMonth.year, selectedTrendMonth.month, {paymentStatus: 'overdue'});
    const trendIncomesHref = dateRangeLink('/incomes', selectedTrendMonth.year, selectedTrendMonth.month);
    const monthExpensesHref = periodLink('/expenses', report.currentFiscalMonth.periods);
    const monthUnpaidExpensesHref = periodLink('/expenses', report.currentFiscalMonth.periods, {
        paymentStatus: 'not_complete',
        declared: 'yes'
    });
    const monthOverdueExpensesHref = periodLink('/expenses', report.currentFiscalMonth.periods, {
        paymentStatus: 'overdue',
        declared: 'yes'
    });
    const monthIncomesHref = periodLink('/incomes', report.currentFiscalMonth.periods);
    const monthInvoicesNotSentHref = periodLink('/incomes', report.currentFiscalMonth.periods, {
        fiscal: 'yes',
        invoiceStatusMode: 'not_emitted'
    });
    const monthInvoicesNotReceivedHref = periodLink('/expenses', report.currentFiscalMonth.periods, {
        declared: 'yes',
        invoiceStatusMode: 'not_received'
    });
    const quarterExpensesHref = periodLink('/expenses', report.currentFiscalQuarter.periods);
    const quarterUnpaidExpensesHref = periodLink('/expenses', report.currentFiscalQuarter.periods, {
        paymentStatus: 'not_complete',
        declared: 'yes'
    });
    const quarterOverdueExpensesHref = periodLink('/expenses', report.currentFiscalQuarter.periods, {
        paymentStatus: 'overdue',
        declared: 'yes'
    });
    const quarterIncomesHref = periodLink('/incomes', report.currentFiscalQuarter.periods);
    const quarterInvoicesNotSentHref = periodLink('/incomes', report.currentFiscalQuarter.periods, {
        fiscal: 'yes',
        invoiceStatusMode: 'not_emitted'
    });
    const quarterInvoicesNotReceivedHref = periodLink('/expenses', report.currentFiscalQuarter.periods, {
        declared: 'yes',
        invoiceStatusMode: 'not_received'
    });
    const monthOptionYear = selectedMonth.year || currentYear;
    const quarterOptionYear = selectedQuarter.year || currentYear;
    const yearOptions = Array.from(new Set([currentYear, annualYear, ...dataYears.filter(year => year >= 2000 && year < currentYear)])).sort((a,b) => b-a)
        .map(year => ({year, href: `/?annualYear=${year}`}));
    const monthOptions = Array.from({length: 12}, (_, index) => ({year: monthOptionYear, month: index + 1}));
    const quarterOptions = Array.from({length: 4}, (_, index) => ({year: quarterOptionYear, quarterIndex: index}));
    const annualPeriods = Array.from({length: report.annualCompletedThroughMonth}, (_, index) => ({
        year: report.annualYear,
        month: index + 1
    }));
    const completedReportMonths = report.months.slice(0, report.reportCompletedThroughMonth);
    const consolidatedPeriodLabel = report.annualCompletedThroughMonth
        ? `${capitalizedMonthName(report.annualCompletedThroughMonth, locale)} ${report.annualYear}`
        : null;
    const consolidatedPeriodCopy = consolidatedPeriodLabel
        ? t('through', {v0: consolidatedPeriodLabel})
        : t('noCompletedMonthsIn', {v0: report.annualYear});
    const consolidatedRangeLabel = consolidatedPeriodLabel
        ? `${capitalizedMonthName(1, locale)} – ${consolidatedPeriodLabel}`
        : t('noCompletedMonthsForYear', {v0: report.annualYear});
    const cashSchedule: CashScheduleItem[] = Array.from({length: 12}, (_, index) => ({
        month: index + 1,
        incoming: 0,
        outgoing: 0,
        overdue: 0
    }));
    pendingIncomes.forEach(income => {
        const scheduledDate = income.dueDate;
        if (!scheduledDate) return;
        const credited = income.credits.reduce((sum, credit) => sum + Number(credit.amount), 0);
        cashSchedule[scheduledDate.getUTCMonth()].incoming += Math.max(0, Number(income.amount) - credited);
    });
    pendingExpenses.forEach(expense => {
        if (!expense.dueDate) return;
        const paid = expense.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
        const residual = Math.max(Number(expense.amount) - paid, 0);
        const item = cashSchedule[expense.dueDate.getUTCMonth()];
        item.outgoing += residual;
        const dueDay = calendarDayNumber(expense.dueDate, current.company.timeZone, true);
        const todayDay = calendarDayNumber(now, current.company.timeZone);
        if (dueDay !== null && todayDay !== null && dueDay < todayDay) item.overdue += residual;
    });

    return <div className="grid dashboard-grid">

        <NewIncomePanel
            showToolbar={false}
            banks={orderedBanks.map(bank => ({id: bank.id, name: bank.name, icon: bank.icon, isFallback: bank.isFallback, isPrimary: bank.id === current.company.primaryBankId}))}
            paymentMethods={orderPaymentMethods(paymentMethods, 'INCOME').map(method => ({id: method.id, name: method.name, icon: method.icon, kind: method.kind, isFallback: method.isFallback, isIncomeDefault: method.isIncomeDefault}))}
            salesChannels={salesChannels}
            customers={customers}
        />
        <NewExpensePanel
            categories={orderedExpenseCategories.map(c => ({
                id: c.id,
                code: c.code,
                name: c.name,
                icon: c.icon,
                isVatSettlementDefault: c.id === current.workspace.vatSettlementCategoryId
            }))}
            banks={orderedBanks.map(b => ({
                id: b.id,
                name: b.name,
                icon: b.icon,
                isFallback: b.isFallback,
                isPrimary: b.id === current.company.primaryBankId
            }))}
            paymentMethods={expensePaymentMethods.map(method => ({
                id: method.id,
                name: method.name,
                icon: method.icon,
                kind: method.kind,
                isFallback: method.isFallback,
                systemRole: method.systemRole, isExpenseDefault: method.isExpenseDefault, cashRegisterDefaultBankId: method.cashRegisterDefaultBankId
            }))}
            suppliers={suppliers.map(s => ({
                id: s.id,
                businessName: s.businessName,
                alias: s.alias,
                email: s.email,
                vatNumber: s.vatNumber,
                iban: s.iban,
                pec: s.pec,
                taxCodeSdi: s.taxCodeSdi,
                internalNotes: s.internalNotes,
                defaultExpenseCategoryId: s.defaultExpenseCategoryId,
                defaultVatRate: s.defaultVatRate?.toString() ?? null,
                systemRole: s.systemRole
            }))}
            initialOpen={(Array.isArray(params.new) ? params.new[0] : params.new) === '1'}
            showToolbar={false}
        />
        <div className="dashboard-actions toolbar-card dashboard-header-card">
            <div className="hidden-sm-down">
                <h2>{t('dashboard')}</h2>
                <p className="muted">{t('consolidatedData')} <strong>{consolidatedPeriodCopy}</strong>. {t('upToDate')}</p>
            </div>
            <div className="actions-row dashboard-top-actions">
                <ExpenseNewTriggerButton className="btn btn-lg btn-primary">
                    <span className="btn-icon btn-icon-add">＋</span> {t('expense')}
                </ExpenseNewTriggerButton>
                <button className="btn btn-lg btn-primary" type="button" data-income-new>
                    <span className="btn-icon btn-icon-add">＋</span> {t('income')}
                </button>
                {/*<Link className="btn btn-lg btn-primary" href="/suppliers?new=1"><span className="btn-icon btn-icon-add">＋</span> Fornitore</Link>*/}
            </div>
            {/*<div className="flex align-center justify-end dashboard-link-selector h100">*/}
            {/*    {fiscalMonth ?*/}
            {/*        <Link className="btn btn-lg btn-ghost dashboard-month-report-link" href={monthReportLink(fiscalMonth.year, fiscalMonth.month)}>*/}
            {/*        <span className="btn-icon" aria-hidden="true">*/}
            {/*            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"*/}
            {/*                 strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">*/}
            {/*                <rect x="3" y="5" width="18" height="16" rx="2"/>*/}
            {/*                <path d="M16 3v4M8 3v4M3 10h18"/>*/}
            {/*                <path d="M8 14h2M14 14h2M8 17h2M14 17h2"/>*/}
            {/*            </svg>*/}
            {/*        </span>*/}
            {/*            Vai al Report mensile*/}
            {/*        </Link> : null}*/}
            {/*</div>*/}
            <DashboardSearch key={`${current.workspace.id}-${current.company.id}`}/>
        </div>

        <div className="dashboard-body-wrapper">
            <DashboardTasks workspaceId={current.workspace.id} companyId={current.company.id} timeZone={current.company.timeZone} now={now}/>

            <div className="dashboard-year-selector">
                <div className="dashboard-title-block mb-6">
                    <div className="info-title-row">
                        <h2 className="hidden-sm-down">{t('summary')}</h2>
                        <h2 className="hidden-sm-up">{t('dashboard')}</h2>
                        <InfoHint compactOnly title={t('dashboard')}>{t('summariesCoverTheIndicatedConsolidatedPeriod')}</InfoHint></div>
                    <p className="muted hidden-sm-down">{t('consolidatedData')} <strong>{consolidatedPeriodCopy}</strong>. {t('upToDate')}</p>
                </div>
                <div className="dashboard-selector-wrapper">
                    <YearNavigation currentYear={currentYear} year={report.annualYear} options={yearOptions}/>
                </div>
            </div>

            <div id="sintesi" className="dashboard-report-charts dashboard-anchor-section">
                <div className="charts-grid dashboard-overview-charts">
                    <ProfitabilitySummaryCard totals={report.totals} year={report.annualYear}
                                              periodLabel={consolidatedRangeLabel}/>
                </div>
            </div>

            <div className="actions-row"><Link className="btn btn-lg btn-default" href={`/months/${annualYear}/1?mode=overall&period=year&returnTo=${encodeURIComponent('/?annualYear=' + annualYear)}`}>{t('exploreReports')} <span className="btn-icon" aria-hidden="true">→</span></Link></div>

            <div className="grid grid-2 dashboard-period-cards">
                <DashboardFiscalAjax key={report.annualYear}
                    annualYear={report.annualYear}
                    monthOptions={monthOptions}
                    quarterOptions={quarterOptions}
                    initialTrend={{
                        year: selectedTrendMonth.year,
                        month: selectedTrendMonth.month,
                        totals: monthlyTrendTotals
                    }}
                    initialTrendQuarter={{periods: trendQuarterPeriods, totals: quarterlyTrendTotals}}
                    initialMonth={{
                        periods: report.currentFiscalMonth.periods,
                        totals: report.currentFiscalMonth.totals
                    }}
                    initialQuarter={{
                        periods: report.currentFiscalQuarter.periods,
                        totals: report.currentFiscalQuarter.totals
                    }}
                />
            </div>

            <div className="dashboard-report-charts">
                <div className="dashboard-insights-grid">
                    <CashScheduleChart items={cashSchedule} year={report.annualYear}/>
                    <VatSituationCard checks={vatChecks} months={completedReportMonths} year={report.annualYear}/>
                </div>
            </div>
        </div>
    </div>;
}
