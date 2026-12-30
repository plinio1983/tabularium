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

function euroInt(value: number | string | null | undefined, fractionDigits = 2) {
    const n = Number(value ?? 0);
    return new Intl.NumberFormat('it-IT', {style: 'currency', currency: 'EUR', minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits}).format(n);
}

function revenuePercentage(value: number, revenue: number) {
    return revenue ? `${(value / revenue * 100).toFixed(1).replace('.', ',')}%` : '—';
}

function monthValue(period: {year: number; month: number}) {
    return `${period.year}-${String(period.month).padStart(2, '0')}`;
}


function safeReturnTo(value: string | string[] | undefined) {
    const raw = Array.isArray(value) ? value[0] : value;
    return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
}

const monthNavLabels = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
const monthSelectLabels = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];

export default async function MonthPage({params, searchParams}: { params: Promise<{ year: string; month: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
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
    const viewerPeriod = `${periodType === 'month' ? capitalize(monthName(month)) + ' ' : periodType === 'quarter' ? quarter + '° trimestre ' : ''}${year}`;
    if (restricted) {
        const [vat, quarters] = await Promise.all([
            getPeriodReport(reportPeriods, current.workspace.id, 'fiscal', current.company.id, current.company.timeZone, {year, month}),
            reconciliation,
        ]);
        return <ReportChartViewer key={viewerPeriod} label={`${viewerPeriod} · IVA`}>
            <div className="grid month-report-page">
                <nav className="actions-row">
                    <Link href="/area">← Area personale</Link>
                    <Link href={`/months/${year - 1}/1?mode=vat&period=year`}>‹ {year - 1}</Link>
                    <ChartTitle presentation><strong>Report IVA {year}</strong></ChartTitle>
                    {year < currentPeriod.year && <Link href={`/months/${year + 1}/1?mode=vat&period=year`}>{year + 1} ›</Link>}
                </nav>
                {canIncludeCurrentMonth && <Link href={`/months/${year}/1?mode=vat&period=year&includeCurrentMonth=${includeCurrentMonth ? 0 : 1}`}>{includeCurrentMonth ? 'Escludi' : 'Includi'} il mese corrente</Link>}
                {reportPeriods.length ? <PeriodVatOverview restricted months={vat.monthlyBreakdown} quarters={quarters} periodType={periodType}/>
                    : <p>Nessun mese concluso nel periodo.</p>}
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
    const periodLabel = periodType === 'month' ? 'mese' : periodType === 'quarter' ? 'trimestre' : 'anno';
    const periodTitle = periodType === 'year' ? 'dell’anno' : `del ${periodLabel}`;
    const recordListQuery = reportPeriods.length ? new URLSearchParams({
        billingPeriodFrom: monthValue(reportPeriods[0]),
        billingPeriodTo: monthValue(reportPeriods[reportPeriods.length - 1])
    }).toString() : '';
    const expenseListQuery = recordListQuery;
    const fiscalTotals = report.summary;
    const metrics: Array<{label: string; value: number; className?: string}> = [
        {label: mode === 'overall' ? 'Entrate' : 'Entrate fiscali', value: report.totals.totalRevenue, className: 'is-gross'},
        {label: mode === 'overall' ? 'Spese' : 'Spese fiscali', value: report.totals.totalExpenses, className: 'is-fiscal'},
        ...(mode === 'overall' ? [
            {label: 'Margine lordo', value: report.totals.grossProfit, className: 'is-gross'},
            {label: 'Utile netto', value: report.totals.estimatedNetProfit, className: 'is-net'},
        ] : [
            {label: 'Utile fiscale', value: report.totals.declaredProfit, className: 'is-fiscal'},
            {label: 'Margine lordo', value: report.totals.grossProfit, className: 'is-gross'},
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
            label: `Tri ${navQuarter}`,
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
                ? 'IVA generata, IVA detraibile e versamenti del periodo di competenza.'
                : mode === 'overall'
                ? 'Entrate e spese del periodo contabile, comprese le somme ancora da accreditare o da saldare. Il calcolo coincide con la dashboard a parità di periodo. L’utile netto tiene conto del saldo IVA prima delle rettifiche.'
                : 'Entrate e spese fiscali del periodo di fatturazione, indipendentemente dalle date di accredito e pagamento. L’utile fiscale esclude l’IVA. I versamenti IVA sono separati dai costi.';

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
                <ReportPeriodTypeSwitch value={view} className="month-report-mode-toggle" ariaLabel="Modalità report"
                    options={[
                        {value: 'overall', label: 'Complessivo', href: `/months/${year}/${month}?mode=overall${periodQuery}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`},
                        {value: 'fiscal', label: 'Fiscale', href: `/months/${year}/${month}?mode=fiscal${periodQuery}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`},
                        {value: 'vat', label: 'IVA', href: `/months/${year}/${month}?mode=vat${periodQuery}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`}
                    ]}/>
                <ReportYearControls options={yearNavOptions} mobileOptions={mobileYearNavOptions} year={year}/>
                <div className="flex">
                    <ReportPeriodTypeSwitch value={periodType} className="report-period-type-toggle segmented-switch" options={[
                        {value: 'month', label: 'Mese', href: `/months/${lastCompletedMonth.year}/${lastCompletedMonth.month}?mode=${view}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`},
                        {value: 'quarter', label: 'Trimestre', href: `/months/${year}/${(quarter - 1) * 3 + 1}?mode=${view}&period=quarter${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`},
                        {value: 'year', label: 'Anno', href: `/months/${year}/1?mode=${view}&period=year${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}`}
                    ]}/>
                    {periodType !== 'year' ? <div className={periodType === 'quarter' ? 'btn-group month-report-month-nav month-report-quarter-nav' : 'btn-group month-report-month-nav'} aria-label={periodType === 'month' ? 'Seleziona mese' : 'Seleziona trimestre'}>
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
                    <ChartTitle presentation><p>{periodType === 'month' ? 'Report mensile' : periodType === 'quarter' ? 'Report trimestrale' : 'Report annuale'}</p></ChartTitle>
                    <div className="info-title-row"><h2>{periodType === 'month' ? `${capitalize(monthName(month))} ${year}` : periodType === 'quarter' ? `${quarter}° trimestre ${year} · ${capitalize(monthName(selectedPeriods[0].month))}–${capitalize(monthName(selectedPeriods[2].month))}` : `${year}`}</h2>
                        <InfoHint compactOnly title={view === 'vat' ? 'Report IVA' : mode === 'overall' ? 'Report complessivo' : 'Report fiscale'}>{reportDescription}</InfoHint>
                        {periodType === 'year' && canIncludeCurrentMonth ? <div className="annual-report-title-month-switch">
                            <ReportCurrentMonthSwitch checked={includeCurrentMonth}/>
                        </div> : null}
                    </div>
                </div>
            </div>
            {periodType !== 'month' ? <div className={`report-period-scope${periodType === 'year' ? ' annual-report-period-scope' : ''}`}>
                <span className="muted">{lastReportPeriod
                    ? `Dati fino a ${monthName(lastReportPeriod.month)} ${lastReportPeriod.year}. ${includeCurrentMonth ? 'Mese in corso incluso.' : 'Sono inclusi soltanto i mesi conclusi.'}`
                    : 'Nessun mese concluso nel periodo.'}</span>
                {canIncludeCurrentMonth ? <ReportCurrentMonthSwitch checked={includeCurrentMonth}/> : null}
            </div> : null}
            {view !== 'vat' && <ExpandableChart chart="summary" showTitle className="grid">
                <div className={`month-report-metrics month-report-metrics-${mode}`}>
                    {metrics.map(metric => <article className={`profitability-summary-kpi ${metric.className}`} key={metric.label}>
                        <span>{metric.label}</span>
                        <strong className={moneyTone(metric.value)}>{euroInt(metric.value)}</strong>
                        <div className={moneyTone(metric.value, 'profitability-summary-percentage')} aria-label={`Percentuale ${metric.label.toLowerCase()} sulle entrate`}>
                            <b>{revenuePercentage(metric.value, report.totals.totalRevenue)}</b>
                            <small>sulle entrate</small>
                        </div>
                    </article>)}
                </div>
                <dl className="month-report-summary-grid month-report-outstanding">
                    <div><dt>Ancora da accreditare</dt><dd>{euroInt(fiscalTotals.nonAccreditato)}</dd></div>
                    <div><dt>Ancora da saldare</dt><dd>{euroInt(fiscalTotals.nonSaldato)}</dd></div>
                </dl>
            </ExpandableChart>}
        </section>

        {view === 'vat' ? (
            reportPeriods.length > 0 ? <PeriodVatOverview quarters={quarters}
                months={report.monthlyBreakdown}
                includeCurrentMonth={includeCurrentMonth}
                returnTo={currentReportHref}
                periodType={periodType}
            /> : <p className="record-empty-state">Nessun dato IVA disponibile per il periodo selezionato.</p>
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
                {mode === 'overall' && <section className="card month-report-section"><h3>IVA</h3>
                    <dl className="month-report-summary-grid">
                        <div><dt>IVA vendite</dt><dd>{euroInt(report.totals.vatToPay)}</dd></div>
                        <div><dt>IVA detraibile sulle spese</dt><dd>{euroInt(report.totals.totalVatOnExpenses)}</dd></div>
                        {report.summary.rettificaIva !== 0 && <div><dt>Rettifica IVA</dt><dd>{euroInt(report.summary.rettificaIva)}</dd></div>}
                        <div><dt>Versamenti IVA registrati</dt><dd>{euroInt(report.totals.paidVat)}</dd></div>
                        <div data-total="vat" className={report.totals.remainingVat > 0 ? 'is-debit' : report.totals.remainingVat < 0 ? 'is-credit' : undefined}>
                            <dt>{report.totals.remainingVat > 0 ? 'Saldo IVA a debito' : report.totals.remainingVat < 0 ? 'Saldo IVA a credito' : 'Saldo IVA'}</dt>
                            <dd>{euroInt(Math.abs(report.totals.remainingVat))}</dd>
                        </div>
                    </dl>
                    <Link className="month-report-vat-detail-link"
                        href={`/months/${year}/${month}?mode=vat${periodQuery}${includeCurrentMonthQuery}&returnTo=${encodeURIComponent(backHref)}#iva`}
                    >Apri il prospetto IVA dettagliato <span className="btn-icon">→</span></Link>
                </section>}
                <section className="card month-report-section"><h3>{mode === 'fiscal' ? 'Indicatori fiscali' : 'Composizione dei movimenti'}</h3>
                    <dl className="month-report-summary-grid">
                        {mode === 'fiscal' ? <>
                            <div><dt>Imponibile entrate</dt><dd>{euroInt(report.totals.taxableIncome)}</dd></div>
                            <div><dt>Fatture non ricevute</dt><dd className="month-report-warning">{fiscalTotals.fattureNonRicevute}</dd></div>
                            <div><dt>Tot. in attesa di fattura</dt><dd className="month-report-warning">{euroInt(fiscalTotals.totaleInAttesaFattura)}</dd></div>
                            <div><dt>Fatture da inviare</dt><dd className="month-report-warning">{fiscalTotals.fattureNonInviate}</dd></div>
                        </> : <>
                            <div data-total="revenue"><dt>Totale entrate</dt><dd>{euroInt(report.totals.totalRevenue)}</dd></div>
                            <div><dt>Entrate fiscali</dt><dd>{euroInt(fiscalTotals.incassoFiscale)}</dd></div>
                            <div><dt>Entrate non fiscali</dt><dd>{euroInt(fiscalTotals.incassoNonFiscale)}</dd></div>
                            <div><dt>Spese non fiscali</dt><dd>{euroInt(fiscalTotals.usciteNonFiscali)}</dd></div>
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
            label={`${viewerPeriod} · ${view === 'vat' ? 'IVA' : mode === 'fiscal' ? 'Fiscale' : 'Complessivo'}`}>
            {reportContent}
        </ReportChartViewer>
        {view !== 'vat' && reportPeriods.length > 0 ? <nav className="month-report-record-links" aria-label={`Movimenti ${periodTitle}`}>
            <Link className="card month-report-record-link is-expense" href={`/expenses?${expenseListQuery}&mobileList=1`}>
                <span>Spese {periodTitle}</span><strong aria-hidden="true">→</strong>
            </Link>
            <Link className="card month-report-record-link is-income" href={`/incomes?${recordListQuery}&mobileList=1`}>
                <span>Entrate {periodTitle}</span><strong aria-hidden="true">→</strong>
            </Link>
        </nav> : null}
    </div>;
}
