import {getTranslations, getLocale} from 'next-intl/server';
import {vatQuarters} from '@/lib/vat-reconciliation';
import {allows} from '@/lib/access-profile';
import ReportReceiptTrendChart from '@/components/ReportReceiptTrendChart';
import {getReportDataYears} from '@/lib/report-data-years';
import {buildReportReceiptTrend} from '@/lib/report-analysis';
import InfoHint from '@/components/InfoHint';
import ReportCurrentMonthSwitch from '@/components/ReportCurrentMonthSwitch';
import {selectReportPeriods} from '@/lib/report-period-selection';
import Link from 'next/link';
import NewExpensePanel from '@/components/NewExpensePanel';
import ReportYearControls from '@/components/ReportYearControls';
import ExpandableChart, {ChartTitle} from '@/components/ExpandableChart';
import ReportChartViewer from '@/components/ReportChartViewer';
import ReportPeriodTypeSwitch from '@/components/ReportPeriodTypeSwitch';
import {prisma} from '@/lib/prisma';
import {getPeriodReport} from '@/lib/reports';
import {moneyTone, monthName} from '@/lib/money';
import {currencyDecimal} from '@/lib/currency-input';
import ReportImpact from '@/components/ReportImpact';
import {buildReportImpact, impactComparisonPeriods} from '@/lib/report-impact';
import {hasWorkspaceRole, workspaceOperationalRoles, requireWorkspace} from '@/lib/auth';
import {lastCompletedMonthInTimeZone, yearMonthInTimeZone} from '@/lib/company-time';
import {orderBanks, orderExpenseCategories, orderPaymentMethods} from '@/lib/workspace-defaults';
import MonthComparisonPanel from '@/components/MonthComparisonPanel';
import PeriodVatOverview from '@/components/PeriodVatOverview';
import PeriodReportCharts from '@/components/PeriodReportCharts';
import MonthlyReportCharts from '@/components/MonthlyReportCharts';
import MonthlyEconomicTrendChart from '@/components/MonthlyEconomicTrendChart';
import PeriodMonthlyMarginChart from '@/components/PeriodMonthlyMarginChart';
import {comparisonPeriod, type MonthComparisonKind} from '@/lib/month-comparison';

function capitalize(value: string) {
    return value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : value;
}

function monthValue(period: {year: number; month: number}) {
    return `${period.year}-${String(period.month).padStart(2, '0')}`;
}

function safeReturnTo(value: string | string[] | undefined) {
    const raw = Array.isArray(value) ? value[0] : value;
    return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
}

export default async function MonthPage({params, searchParams}: { params: Promise<{ year: string; month: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
    const t = await getTranslations('analytics');
    const locale = await getLocale();
    function euroInt(value: number | string | null | undefined, fractionDigits = 2) {
        const n = Number(value ?? 0);
        return new Intl.NumberFormat(locale, {style: 'currency', currency: 'EUR', minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits}).format(n);
    }
    function revenuePercentage(value: number, revenue: number) {
        return revenue ? `${(value / revenue * 100).toFixed(1).replace('.', currencyDecimal(locale))}%` : '—';
    }
    const monthSelectLabels = Array.from({length: 12}, (_, index) => capitalize(monthName(index + 1, locale)));
    const monthNavLabels = monthSelectLabels.map(name => name.slice(0, 3));
    const resolvedParams = await params;
    const query = (await searchParams) ?? {};
    const year = Number(resolvedParams.year);
    const month = Number(resolvedParams.month);
    const rawPeriodType = Array.isArray(query.period) ? query.period[0] : query.period;
    const periodType: 'month' | 'quarter' | 'year' = rawPeriodType === 'quarter' || rawPeriodType === 'year' ? rawPeriodType : 'month';
    const quarter = Math.floor((month - 1) / 3) + 1;
    const rawMode = Array.isArray(query.mode) ? query.mode[0] : query.mode;
    const view = rawMode === 'vat' || rawMode === 'fiscal' ? rawMode : 'overall';
    const current = await requireWorkspace(view === 'vat' ? '/months/iva' : '/months');
    const mode = view === 'overall' ? 'overall' : 'fiscal';
    const rawComparisonKind = Array.isArray(query.compare) ? query.compare[0] : query.compare;
    const comparisonKind: MonthComparisonKind = rawComparisonKind === 'year' || rawComparisonKind === 'custom'
        ? rawComparisonKind
        : 'previous';
    const rawComparisonMonth = Array.isArray(query.compareMonth) ? query.compareMonth[0] : query.compareMonth;
    const comparedPeriod = comparisonPeriod({year, month}, comparisonKind, rawComparisonMonth);
    const backHref = safeReturnTo(query.returnTo);
    const now = new Date();
    const currentPeriod = yearMonthInTimeZone(current.company.timeZone, now);
    const lastCompletedMonth = lastCompletedMonthInTimeZone(current.company.timeZone, now);
    const rawIncludeCurrentMonth = Array.isArray(query.includeCurrentMonth) ? query.includeCurrentMonth[0] : query.includeCurrentMonth;
    const includeCurrentMonthQuery = rawIncludeCurrentMonth === '1' ? '&includeCurrentMonth=1' : '';
    const {selectedPeriods, reportPeriods, canIncludeCurrentMonth, includeCurrentMonth} = selectReportPeriods({
        year, month, type: periodType, includeCurrentMonth: rawIncludeCurrentMonth === '1'
    }, now, current.company.timeZone);
    const restricted = current.membership.accessProfileId != null;
    const canAdjust = restricted ? allows(current.membership, 'vatAdjustments') : current.membership.role === 'OWNER';
    const closingQuarters = reportPeriods.filter(p => p.month % 3 === 0 && p.year * 12 + p.month <= currentPeriod.year * 12 + currentPeriod.month)
        .map(p => p.month / 3);
    const reconciliation = view === 'vat' ? vatQuarters({workspaceId: current.workspace.id, companyId: current.company.id}, year, closingQuarters, canAdjust) : Promise.resolve([]);
    const viewerPeriod = `${periodType === 'month' ? capitalize(monthName(month, locale)) + ' ' : periodType === 'quarter' ? t('quarterNumber', {v0: quarter}) + ' ' : ''}${year}`;
    if (restricted) {
        const [vat, quarters] = await Promise.all([
            getPeriodReport(reportPeriods, current.workspace.id, 'fiscal', current.company.id, current.company.timeZone, {year, month}),
            reconciliation,
        ]);
        return <ReportChartViewer key={viewerPeriod} label={`${viewerPeriod} · ${t('vat')}`}>
            <div className="grid month-report-page">
                <nav className="actions-row">
                    <Link href="/area">{t('personalArea')}</Link>
                    <Link href={`/months/${year - 1}/1?mode=vat&period=year`}>‹ {year - 1}</Link>
                    <ChartTitle presentation><strong>{t('vatReport')} {year}</strong></ChartTitle>
                    {year < currentPeriod.year && <Link href={`/months/${year + 1}/1?mode=vat&period=year`}>{year + 1} ›</Link>}
                </nav>
                {canIncludeCurrentMonth && <Link href={`/months/${year}/1?mode=vat&period=year&includeCurrentMonth=${includeCurrentMonth ? 0 : 1}`}>{includeCurrentMonth ? t('exclude') : t('include')} {t('theCurrentMonth')}</Link>}
                {reportPeriods.length ? <PeriodVatOverview restricted months={vat.monthlyBreakdown} quarters={quarters} periodType={periodType}/>
                    : <p>{t('noCompletedMonthsInThisPeriod')}</p>}
            </div>
        </ReportChartViewer>;
    }
    const lastReportPeriod = reportPeriods.at(-1);
    const currentYear = currentPeriod.year;
    const currentMonth = currentPeriod.month;
    const showEmployees = view !== 'vat' && current.membership.accessProfileId == null && hasWorkspaceRole(current.membership.role, workspaceOperationalRoles);
    const comparisonPeriods = impactComparisonPeriods(reportPeriods, periodType, comparedPeriod);
    const [quarters, report, comparisonReport, categories, banks, paymentMethods, suppliers, expenseYearBounds, incomeYearBounds, paymentYearBounds, creditYearBounds, dataYears] = await Promise.all([
        reconciliation,
        getPeriodReport(reportPeriods, current.workspace.id, mode, current.company.id, current.company.timeZone, {year, month}, showEmployees),
        view !== 'vat' && comparisonPeriods.length ? getPeriodReport(comparisonPeriods, current.workspace.id, mode, current.company.id, current.company.timeZone) : Promise.resolve(null),
        prisma.expenseCategory.findMany({where: {workspaceId: current.workspace.id}, orderBy: {id: 'asc'}}),
        prisma.bank.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.paymentMethod.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.supplier.findMany({
            where: {workspaceId: current.workspace.id},
            orderBy: {businessName: 'asc'},
            take: 100
        }),
        prisma.expense.aggregate({
            where: {workspaceId: current.workspace.id, companyId: current.company.id},
            _min: {year: true, receivedDate: true}
        }),
        prisma.income.aggregate({
            where: {workspaceId: current.workspace.id, companyId: current.company.id},
            _min: {billingYear: true, orderDate: true}
        }),
        prisma.expensePayment.aggregate({
            where: {expense: {workspaceId: current.workspace.id, companyId: current.company.id}},
            _min: {paymentDate: true}
        }),
        prisma.incomeCredit.aggregate({
            where: {income: {workspaceId: current.workspace.id, companyId: current.company.id}},
            _min: {creditDate: true}
        }),
        getReportDataYears(current.workspace.id, current.company.id, currentYear, current.company.timeZone),
    ]);
    const orderedCategories = orderExpenseCategories(categories);
    const orderedBanks = orderBanks(banks);
    const expensePaymentMethods = orderPaymentMethods(paymentMethods, 'EXPENSE');
    const periodQuery = periodType === 'month' ? '' : `&period=${periodType}`;
    const monthlyReceipts = periodType !== 'month';
    const receiptTrend = view === 'vat' ? [] : buildReportReceiptTrend(report, current.company.timeZone, monthlyReceipts);
    const receiptChart = <ReportReceiptTrendChart key={`receipts-${year}-${month}-${periodType}-${mode}-${includeCurrentMonth}`} points={receiptTrend} monthly={monthlyReceipts}/>;
    const currentReportHref = `/months/${year}/${month}?mode=${view}${periodQuery}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`;
    const periodTitle = periodType === 'year' ? t('forYear') : periodType === 'quarter' ? t('forQuarter') : t('forMonth');
    const recordListQuery = reportPeriods.length ? new URLSearchParams({
        billingPeriodFrom: monthValue(reportPeriods[0]),
        billingPeriodTo: monthValue(reportPeriods[reportPeriods.length - 1])
    }).toString() : '';
    const expenseListQuery = recordListQuery;
    const fiscalTotals = report.summary;
    const metrics: Array<{label: string; value: number; className?: string}> = [
        {label: mode === 'overall' ? t('incomePlural') : t('taxableSales'), value: report.totals.totalRevenue, className: 'is-gross'},
        {label: mode === 'overall' ? t('expenses') : t('taxRelatedExpenses'), value: report.totals.totalExpenses, className: 'is-fiscal'},
        ...(mode === 'overall' ? [
            {label: t('grossMargin'), value: report.totals.grossProfit, className: 'is-gross'},
            {label: t('netProfit'), value: report.totals.estimatedNetProfit, className: 'is-net'},
        ] : [
            {label: t('taxableProfit'), value: report.totals.declaredProfit, className: 'is-fiscal'},
            {label: t('grossMargin'), value: report.totals.grossProfit, className: 'is-gross'},
        ]),
    ];
    const monthNavOptions = monthNavLabels.map((label, index) => {
        const navMonth = index + 1;
        const href = `/months/${year}/${navMonth}?mode=${view}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`;
        return {
            label,
            selectLabel: monthSelectLabels[index],
            href,
            month: navMonth,
            disabled: year > currentYear || (year === currentYear && navMonth > currentMonth)
        };
    });
    const quarterNavOptions = Array.from({length: 4}, (_, index) => {
        const navQuarter = index + 1;
        const navMonth = index * 3 + 1;
        return {
            quarter: navQuarter,
            label: t('quarterAbbreviation', {v0: navQuarter}),
            href: `/months/${year}/${navMonth}?mode=${view}&period=quarter${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`,
            disabled: year > currentYear || (year === currentYear && navQuarter > Math.floor((currentMonth - 1) / 3) + 1)
        };
    });
    const firstAvailableYear = Math.min(
        year,
        currentYear,
        ...[
            expenseYearBounds._min.year,
            expenseYearBounds._min.receivedDate?.getUTCFullYear(),
            incomeYearBounds._min.billingYear,
            incomeYearBounds._min.orderDate?.getUTCFullYear(),
            paymentYearBounds._min.paymentDate?.getUTCFullYear(),
            creditYearBounds._min.creditDate ? yearMonthInTimeZone(current.company.timeZone, creditYearBounds._min.creditDate).year : null,
        ].filter((value): value is number => Number.isInteger(value))
    );
    const lastAvailableYear = Math.max(year, currentYear);
    const yearOption = (navYear: number) => {
        const navMonth = periodType === 'year'
            ? 1
            : periodType === 'quarter'
                ? Math.min((quarter - 1) * 3 + 1, navYear === currentYear ? (Math.floor((currentMonth - 1) / 3) * 3 + 1) : 10)
                : (navYear === currentYear ? Math.min(month, currentMonth) : month);
        return {
            year: navYear,
            href: `/months/${navYear}/${navMonth}?mode=${view}${periodQuery}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`
        };
    };
    const yearNavOptions = Array.from({length: lastAvailableYear - firstAvailableYear + 1}, (_, index) => lastAvailableYear - index).map(yearOption);
    const mobileYearNavOptions = dataYears.map(yearOption);
    const chartMonths = periodType === 'quarter'
        ? selectedPeriods.map(period => ({
            ...period,
            totals: report.monthlyBreakdown.find(item => item.year === period.year && item.month === period.month)?.totals
                ?? {incassoTotale: 0, speseTotali: 0, utileFiscale: 0, utileLordo: 0, utileNetto: 0},
        }))
        : report.monthlyBreakdown.filter(item =>
            item.totals.incassoTotale !== 0 || item.totals.speseTotali !== 0 ||
            (mode === 'fiscal' ? item.totals.utileFiscale : item.totals.utileLordo) !== 0
        );

    const reportDescription = view === 'vat'
                ? t('outputVatDeductibleVatAndPayments')
                : mode === 'overall'
                ? t('incomeAndExpensesForTheAccounting')
                : t('taxableSalesAndTaxRelatedExpenses');

    const reportContent = <div className="grid month-report-page">
        <NewExpensePanel
            categories={orderedCategories.map(category => ({
                id: category.id,
                code: category.code,
                name: category.name,
                icon: category.icon,
                isVatSettlementDefault: category.id === current.workspace.vatSettlementCategoryId
            }))}
            banks={orderedBanks.map(bank => ({
                id: bank.id,
                name: bank.name,
                icon: bank.icon,
                isFallback: bank.isFallback, isPrimary: bank.id === current.company.primaryBankId
            }))}
            paymentMethods={expensePaymentMethods.map(method => ({
                id: method.id,
                name: method.name,
                icon: method.icon,
                kind: method.kind,
                isFallback: method.isFallback,
                systemRole: method.systemRole, isExpenseDefault: method.isExpenseDefault, cashRegisterDefaultBankId: method.cashRegisterDefaultBankId
            }))}
            suppliers={suppliers.map(supplier => ({
                id: supplier.id,
                businessName: supplier.businessName,
                alias: supplier.alias,
                email: supplier.email,
                vatNumber: supplier.vatNumber,
                iban: supplier.iban,
                pec: supplier.pec,
                taxCodeSdi: supplier.taxCodeSdi,
                systemRole: supplier.systemRole,
                internalNotes: supplier.internalNotes,
                defaultExpenseCategoryId: supplier.defaultExpenseCategoryId,
                defaultVatRate: supplier.defaultVatRate?.toString() ?? null
            }))}
            initialExpense={{month: periodType === 'year' ? (year === currentYear ? currentMonth : 12) : periodType === 'quarter' ? (year === currentYear && quarter === Math.floor((currentMonth - 1) / 3) + 1 ? currentMonth : quarter * 3) : month, year}}
            showToolbar={false}
        />
        <section className="month-report-header">
            <div className="month-report-navigation">
                <ReportPeriodTypeSwitch value={view} className="month-report-mode-toggle" ariaLabel={t('reportMode')}
                    options={[
                        {value: 'overall', label: t('overall'), href: `/months/${year}/${month}?mode=overall${periodQuery}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`},
                        {value: 'fiscal', label: t('tax'), href: `/months/${year}/${month}?mode=fiscal${periodQuery}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`},
                        {value: 'vat', label: t('vat'), href: `/months/${year}/${month}?mode=vat${periodQuery}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`}
                    ]}/>
                <ReportYearControls options={yearNavOptions} mobileOptions={mobileYearNavOptions} year={year}/>
                <div className="flex">
                    <ReportPeriodTypeSwitch value={periodType} className="report-period-type-toggle segmented-switch" options={[
                        {value: 'month', label: t('month'), href: `/months/${lastCompletedMonth.year}/${lastCompletedMonth.month}?mode=${view}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`},
                        {value: 'quarter', label: t('quarterLabel'), href: `/months/${year}/${(quarter - 1) * 3 + 1}?mode=${view}&period=quarter${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`},
                        {value: 'year', label: t('year'), href: `/months/${year}/1?mode=${view}&period=year${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`}
                    ]}/>
                    {periodType !== 'year' ? <div className={periodType === 'quarter' ? 'btn-group month-report-month-nav month-report-quarter-nav' : 'btn-group month-report-month-nav'} aria-label={periodType === 'month' ? t('selectMonth') : t('selectQuarter')}>
                        {(periodType === 'month' ? monthNavOptions : quarterNavOptions).map((option) => {
                            const optionValue = 'month' in option ? option.month : option.quarter;
                            const isActive = optionValue === (periodType === 'month' ? month : quarter);
                            return option.disabled
                                ? <button className="btn-lg btn-action month-report-month-button" type="button" disabled key={optionValue}>{option.label}</button>
                                : <Link scroll={false} className={isActive ? 'btn-lg btn-action btn-active month-report-month-button' : 'btn-lg btn-action month-report-month-button'} href={option.href} aria-current={isActive ? 'page' : undefined} key={optionValue}>{option.label}</Link>;
                        })}
                    </div> : null}
                </div>
            </div>

            <div className={`month-report-title${periodType === 'year' ? ' annual-report-title' : ''}`}>
                <div>
                    <ChartTitle presentation><p>{periodType === 'month' ? t('monthlyReport') : periodType === 'quarter' ? t('quarterlyReport') : t('annualReport')}</p></ChartTitle>
                    <div className="info-title-row"><h2>{periodType === 'month' ? `${capitalize(monthName(month, locale))} ${year}` : periodType === 'quarter' ? t('quarterRange', {v0: quarter, v1: year, v2: capitalize(monthName(selectedPeriods[0].month, locale)), v3: capitalize(monthName(selectedPeriods[2].month, locale))}) : `${year}`}</h2>
                        <InfoHint compactOnly title={view === 'vat' ? t('vatReport') : mode === 'overall' ? t('overallReport') : t('taxReport')}>{reportDescription}</InfoHint>
                        {periodType === 'year' && canIncludeCurrentMonth ? <div className="annual-report-title-month-switch">
                            <ReportCurrentMonthSwitch checked={includeCurrentMonth}/>
                        </div> : null}
                    </div>
                </div>
            </div>
            {periodType !== 'month' ? <div className={`report-period-scope${periodType === 'year' ? ' annual-report-period-scope' : ''}`}>
                <span className="muted">{lastReportPeriod
                    ? t('dataThrough', {v0: monthName(lastReportPeriod.month, locale), v1: lastReportPeriod.year, v2: includeCurrentMonth ? t('currentMonthIncluded') : t('onlyCompletedMonthsAreIncluded')})
                    : t('noCompletedMonthsInThisPeriod')}</span>
                {canIncludeCurrentMonth ? <ReportCurrentMonthSwitch checked={includeCurrentMonth}/> : null}
            </div> : null}
            {view !== 'vat' && <ExpandableChart chart="summary" showTitle className="grid">
                <div className={`month-report-metrics month-report-metrics-${mode}`}>
                    {metrics.map(metric => <article className={`profitability-summary-kpi ${metric.className}`} key={metric.label}>
                        <span>{metric.label}</span>
                        <strong className={moneyTone(metric.value)}>{euroInt(metric.value)}</strong>
                        <div className={moneyTone(metric.value, 'profitability-summary-percentage')} aria-label={t('asAPercentageOfIncome', {v0: metric.label.toLowerCase()})}>
                            <b>{revenuePercentage(metric.value, report.totals.totalRevenue)}</b>
                            <small>{t('ofIncome')}</small>
                        </div>
                    </article>)}
                </div>
                <dl className="month-report-summary-grid month-report-outstanding">
                    <div><dt>{t('stillReceivable')}</dt><dd>{euroInt(fiscalTotals.nonAccreditato)}</dd></div>
                    <div><dt>{t('stillPayable')}</dt><dd>{euroInt(fiscalTotals.nonSaldato)}</dd></div>
                </dl>
            </ExpandableChart>}
        </section>

        {view === 'vat' ? (
            reportPeriods.length > 0 ? <PeriodVatOverview quarters={quarters}
                months={report.monthlyBreakdown}
                includeCurrentMonth={includeCurrentMonth}
                returnTo={currentReportHref}
                periodType={periodType}
            /> : <p className="record-empty-state">{t('noVatDataForTheSelected')}</p>
        ) : <>
            {periodType !== 'month' ? <PeriodMonthlyMarginChart data={chartMonths} annual={periodType === 'year'} mode={mode} returnTo={currentReportHref}/> : null}

            {periodType !== 'month' ? <MonthlyEconomicTrendChart
                key={`${year}-${quarter}-${periodType}-${mode}`}
                data={report.monthlyBreakdown}
                year={year}
                mode={mode}
                returnTo={currentReportHref}
            /> : null}

            <ExpandableChart chart={mode === 'overall' ? 'movements' : 'indicators'} className={`grid month-report-panels${mode === 'overall' ? ' grid-2' : ''}`}>
                {mode === 'overall' && <section className="card month-report-section"><h3>{t('vat')}</h3>
                    <dl className="month-report-summary-grid">
                        <div><dt>{t('outputVatOnSales')}</dt><dd>{euroInt(report.totals.vatToPay)}</dd></div>
                        <div><dt>{t('deductibleVatOnExpenses')}</dt><dd>{euroInt(report.totals.totalVatOnExpenses)}</dd></div>
                        {report.summary.rettificaIva !== 0 && <div><dt>{t('vatAdjustment')}</dt><dd>{euroInt(report.summary.rettificaIva)}</dd></div>}
                        <div><dt>{t('recordedVatPayments')}</dt><dd>{euroInt(report.totals.paidVat)}</dd></div>
                        <div data-total="vat" className={report.totals.remainingVat > 0 ? 'is-debit' : report.totals.remainingVat < 0 ? 'is-credit' : undefined}>
                            <dt>{report.totals.remainingVat > 0 ? t('vatPayable') : report.totals.remainingVat < 0 ? t('vatCredit') : t('vatBalance')}</dt>
                            <dd>{euroInt(Math.abs(report.totals.remainingVat))}</dd>
                        </div>
                    </dl>
                    <Link className="month-report-vat-detail-link"
                        href={`/months/${year}/${month}?mode=vat${periodQuery}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}#iva`}
                    >{t('openDetailedVatStatement')} <span className="btn-icon">→</span></Link>
                </section>}
                <section className="card month-report-section"><h3>{mode === 'fiscal' ? t('taxIndicators') : t('transactionBreakdown')}</h3>
                    <dl className="month-report-summary-grid">
                        {mode === 'fiscal' ? <>
                            <div><dt>{t('taxableRevenue')}</dt><dd>{euroInt(report.totals.taxableIncome)}</dd></div>
                            <div><dt>{t('invoicesNotReceived')}</dt><dd className="month-report-warning">{fiscalTotals.fattureNonRicevute}</dd></div>
                            <div><dt>{t('totalAwaitingInvoice')}</dt><dd className="month-report-warning">{euroInt(fiscalTotals.totaleInAttesaFattura)}</dd></div>
                            <div><dt>{t('invoicesToSend')}</dt><dd className="month-report-warning">{fiscalTotals.fattureNonInviate}</dd></div>
                        </> : <>
                            <div data-total="revenue"><dt>{t('totalIncome')}</dt><dd>{euroInt(report.totals.totalRevenue)}</dd></div>
                            <div><dt>{t('taxableSales')}</dt><dd>{euroInt(fiscalTotals.incassoFiscale)}</dd></div>
                            <div><dt>{t('nonTaxableIncome')}</dt><dd>{euroInt(fiscalTotals.incassoNonFiscale)}</dd></div>
                            <div><dt>{t('nonTaxExpenses')}</dt><dd>{euroInt(fiscalTotals.usciteNonFiscali)}</dd></div>
                        </>}
                    </dl>
                </section>
            </ExpandableChart>
            {periodType === 'month' && comparisonReport ? <MonthComparisonPanel
                current={{
                    year,
                    month,
                    totals: report.totals,
                    hasMovements: report.expenses.length > 0 || report.incomes.length > 0
                }}
                comparison={{
                    year: comparedPeriod.year,
                    month: comparedPeriod.month,
                    totals: comparisonReport.totals,
                    hasMovements: comparisonReport.expenses.length > 0 || comparisonReport.incomes.length > 0
                }}
                kind={comparisonKind}
                mode={mode}
                returnTo={backHref}
                isCurrentMonth={year === currentYear && month === currentMonth}
            /> : null}
            {periodType === 'month' ? <MonthlyReportCharts report={report} timeZone={current.company.timeZone} workspaceId={current.workspace.id} companyId={current.company.id} receiptChart={receiptChart}/> : null}
            {periodType !== 'month' && reportPeriods.length > 0 ? <PeriodReportCharts report={report} timeZone={current.company.timeZone}
                period={{type: periodType, quarter, mode, returnTo: currentReportHref}} receiptChart={receiptChart}/> : null}
            {periodType !== 'month' && reportPeriods.length === 0 ? receiptChart : null}
            {comparisonReport && <ReportImpact key={currentReportHref + rawComparisonKind + rawComparisonMonth}
                groups={buildReportImpact(report, comparisonReport, showEmployees)} periods={reportPeriods}
                comparison={comparisonPeriods} returnTo={currentReportHref + (periodType === 'month' ? '&compare=' + comparisonKind + '&compareMonth=' + monthValue(comparedPeriod) : '')}/>}
        </>}
    </div>;

    return <div className="grid">
        <ReportChartViewer key={currentReportHref}
            label={`${viewerPeriod} · ${view === 'vat' ? t('vat') : mode === 'fiscal' ? t('tax') : t('overall')}`}>
            {reportContent}
        </ReportChartViewer>
        {view !== 'vat' && reportPeriods.length > 0 ? <nav className="month-report-record-links" aria-label={t('transactions', {v0: periodTitle})}>
            <Link className="card month-report-record-link is-expense" href={`/expenses?${expenseListQuery}&mobileList=1`}>
                <span>{t('expenses')} {periodTitle}</span><strong aria-hidden="true">→</strong>
            </Link>
            <Link className="card month-report-record-link is-income" href={`/incomes?${recordListQuery}&mobileList=1`}>
                <span>{t('incomePlural')} {periodTitle}</span><strong aria-hidden="true">→</strong>
            </Link>
        </nav> : null}
    </div>;
}
