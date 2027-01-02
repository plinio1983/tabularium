import {accountingYear} from '@/lib/accounting-year';
import {getTranslations, getLocale} from 'next-intl/server';
import {useTranslations, useLocale} from 'next-intl';
import RecordFiltersReset from '@/components/RecordFiltersReset';
import {linkedListContextEntries, resetRecordListHref} from '@/lib/linked-record-list';
import {incomeFiscalAmount, incomeVatAmount} from '@/lib/cash-register-lines';
import {resolveIncomeSearch, matchesIncomeSearch, matchesIncomeSearchPeriod, inputDefault, fiscalQuarterRange, matchesBillingPeriod, matchesIsoDate} from '@/lib/incomes-search';
import InfoHint from '@/components/InfoHint';
import IncomeTypeSwitch from '@/components/IncomeTypeSwitch';
import {summarizeIncomeReceipts} from '@/lib/income-receipt-summary';
import MobileRecordViews, {MobileRecordCloseButton} from '@/components/MobileRecordViews';
import {isSingleMonthRange} from '@/lib/list-month-groups';
import {normalizeDashboardTaskParams, matchesIncomeTask} from '@/lib/dashboard-tasks';
import {redirect} from 'next/navigation';
import Link from 'next/link';
import {prisma} from '@/lib/prisma';
import {euro, moneyTone} from '@/lib/money';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import IncomeFiltersDrawer from '@/components/IncomeFiltersDrawer';
import {quickPeriodYears} from '@/lib/period-selector';
import IncomeTrendSelectors from '@/components/IncomeTrendSelectors';
import IncomeListViews from '@/components/IncomeListViews';
import {incomeCashRegisterGroupKey, prepareIncomeList} from '@/lib/income-list';
import {badgeClass, fiscalStyles} from '@/lib/income-ui';
import {requireWorkspace} from '@/lib/auth';
import {calendarDateInput, civilDateInTimeZone, dateInputInTimeZone} from '@/lib/company-time';
import {orderBanks, orderPaymentMethods} from '@/lib/workspace-defaults';
import {stripFlashRecord, stripFlashSearchParams} from '@/lib/flash';
import {compareDate, compareNumber, compareText} from '@/lib/mobile-sort';
import LiveSearch from '@/components/LiveSearch';
import {incomeCreditState} from '@/lib/income-status';
import {matchesEntityQuickSearch} from '@/lib/entity-quick-search';

function dateSortValue(value?: Date | null) {
    return value ? String(new Date(value).getTime()) : '';
}

function formatDateInputLabel(value: string) {
    if (!value) return '';
    const [year, month, day] = value.split('-');
    return year && month && day ? `${day}/${month}/${year}` : value;
}

function reportMonthFromRange(monthFrom: string, monthTo: string, dateFrom: string, dateTo: string) {
    if (monthFrom && monthFrom === monthTo) {
        const [year, month] = monthFrom.split('-').map(Number);
        if (year && month >= 1 && month <= 12) return {year, month};
    }
    if (dateFrom && dateTo) {
        const [fromYear, fromMonth] = dateFrom.split('-').map(Number);
        const [toYear, toMonth] = dateTo.split('-').map(Number);
        if (fromYear === toYear && fromMonth === toMonth && fromYear && fromMonth >= 1 && fromMonth <= 12) {
            return {year: fromYear, month: fromMonth};
        }
    }
    return null;
}

function vatAmountFromGross(amount: number, vatRate: number) {
    if (!vatRate) return 0;
    return amount * (vatRate / (100 + vatRate));
}

function periodInputValue(month: number, year: number) {
    return `${year}-${String(month).padStart(2, '0')}`;
}

function optionLabel(options: Array<string[]>, value: string) {
    return options.find(option => option[0] === value)?.[1] ?? value;
}

function IncomeBreakdownChart({title, description, data}: {
    title: string;
    description: string;
    data: Array<{ name: string; code: string; total: number }>
}) {
    const tr = useTranslations('records');
    const locale = useLocale();
    const max = Math.max(...data.map(item => item.total), 0);
    const total = data.reduce((sum, item) => sum + item.total, 0);

    return <div className="card category-chart-card embedded-chart-card income-chart">
        <div className="card-heading-row">
            <div>
                <div className="info-title-row"><h2>{title}</h2><InfoHint compactOnly title={tr('howToReadThisChart')}>{description}</InfoHint></div><p className="muted info-hint-desktop-text">{description}</p>
            </div>
            <span className="badge">{tr('total')} {euro(total, locale)}</span>
        </div>
        {data.length ? <div className="category-chart-list">
            {data.map(item => {
                const percentage = total ? (item.total / total) * 100 : 0;
                const width = max ? Math.max((item.total / max) * 100, 4) : 0;
                return <div className="category-chart-row" key={`${item.code}-${item.name}`}>
                    <div className="category-chart-label">
                        <strong>{item.code}</strong>
                        <span>{item.name}</span>
                        {/*<div className="category-chart-value">*/}
                        {/*  <span className={moneyTone(item.total)}>{euro(item.total)}</span>*/}
                        {/*  <small>{percentage.toFixed(1)}%</small>*/}
                        {/*</div>*/}
                    </div>
                    <div className="category-chart-bar-wrap" aria-label={`${item.name}: ${euro(item.total, locale)}`}>
                        <div className="category-chart-bar" style={{width: `${width}%`}}/>
                    </div>
                    <div className="category-chart-value">
                        <strong className={moneyTone(item.total)}>{euro(item.total, locale)}</strong><small>{percentage.toFixed(1)}%</small>
                    </div>
                </div>;
            })}
        </div> : <p className="muted">{tr('noIncomeInTheFilteredResults')}</p>}
    </div>;
}

const incomePieChartColors = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0f766e', '#db2777', '#64748b'];

// function IncomePieBreakdownChart({title, data}: {
//     title: string;
//     data: Array<{ name: string; code: string; total: number }>
//     }) {
//     const total = data.reduce((sum, item) => sum + item.total, 0);
//     const orderedData = [...data].sort((a, b) => b.total - a.total);
//     const groupedData = orderedData.length > 5
//         ? [...orderedData.slice(0, 4), orderedData.slice(4).reduce((other, item) => ({
//             name: 'Altri canali',
//             code: 'ALTRO',
//             total: other.total + item.total
//         }), {name: 'Altri canali', code: 'ALTRO', total: 0})]
//         : orderedData;
//
//     return <section className="category-chart-card category-pie-chart income-chart summary-composition-card">
//         <div className="card-heading-row">
//             <div>
//                 <h2>{title}</h2>
//                 <p className="muted">Peso dei canali di vendita sul totale filtrato.</p>
//             </div>
//         </div>
//         {groupedData.length && total > 0 ? <div className="composition-pie-legend summary-composition-list"
//                                                    aria-label={title}>
//                 {groupedData.map((item, index) => {
//                     const percentage = total ? (item.total / total) * 100 : 0;
//                     return <div className="composition-pie-row-wrap" key={`${item.code}-${item.name}`}>
//                         <div className="composition-pie-legend-row">
//                             <span className="composition-pie-dot" style={{background: incomePieChartColors[index % incomePieChartColors.length]}}/>
//                             <div><strong className="hidden-mobile">{item.code}</strong><span>{item.name}</span></div>
//                             <div className="justify-end">
//                                 <strong className={moneyTone(item.total)}>{euro(item.total)}</strong><small>{percentage.toFixed(1)}%</small>
//                             </div>
//                         </div>
//                         <div className="composition-pie-bar-track">
//                             <div className="composition-pie-bar" style={{
//                                 width: `${percentage.toFixed(1)}%`,
//                                 background: incomePieChartColors[index % incomePieChartColors.length]
//                             }}/>
//                         </div>
//                     </div>;
//                 })}
//         </div> : <p className="muted">Nessuna entrata presente nei risultati filtrati.</p>}
//     </section>;
// }

function IncomeVerticalBarChart({title, description, data}: {
    title: string;
    description: string;
    data: Array<{ name: string; code: string; total: number }>
}) {
    const tr = useTranslations('records');
    const locale = useLocale();
    const max = Math.max(...data.map(item => item.total), 0);
    const total = data.reduce((sum, item) => sum + item.total, 0);

    return <div className="income-sales-channel-chart" aria-label={title}>
        <div className="card-heading-row">
            <div>
                <div className="info-title-row"><h2>{title}</h2><InfoHint compactOnly title={tr('howToReadThisChart')}>{description}</InfoHint></div><p className="muted info-hint-desktop-text">{description}</p>
            </div>
            <span className="badge">{tr('total')} {euro(total, locale)}</span>
        </div>
        {data.length ? <div className="income-vertical-chart" role="list">
            {data.map(item => {
                const percentage = total ? (item.total / total) * 100 : 0;
                const height = max ? Math.max((item.total / max) * 100, 6) : 0;
                return <div className="income-vertical-chart-item" key={`${item.code}-${item.name}`} role="listitem">
                    <div className="income-vertical-chart-value">
                        <strong className={moneyTone(item.total)}>{euro(item.total, locale)}</strong>
                        <small>{percentage.toFixed(1)}%</small>
                    </div>
                    <div className="income-vertical-chart-bar-wrap" aria-label={`${item.name}: ${euro(item.total, locale)}`}>
                        <div className="income-vertical-chart-bar" style={{height: `${height}%`}}/>
                    </div>
                    <div className="income-vertical-chart-label" title={item.name}>
                        <strong>{item.code}</strong>
                        <span>{item.name}</span>
                    </div>
                </div>;
            })}
        </div> : <p className="muted">{tr('noIncomeInTheFilteredResults')}</p>}
    </div>;
}

export default async function IncomesPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const invoiceStatusOptions = [
        ['NON_INVIATA', tr('notSent')],
        ['PARZIALE', tr('partiallyInvoiced')],
        ['EMESSA', tr('issued')],
        ['not_emitted', tr('notIssued')]
    ];
    const incomeMobileSortOptions = [
        {value: 'orderDate_desc', label: tr('newestOrderDate2')},
        {value: 'orderDate_asc', label: tr('oldestOrderDate2')},
        {value: 'creditDate_desc', label: tr('latestReceiptDate')},
        {value: 'creditDate_asc', label: tr('earliestReceiptDate')},
        {value: 'billingPeriod_desc', label: tr('latestBillingPeriod2')},
        {value: 'billingPeriod_asc', label: tr('earliestBillingPeriod2')},
        {value: 'salesChannel_asc', label: tr('salesChannelAZ')},
        {value: 'salesChannel_desc', label: tr('salesChannelZA')},
        {value: 'description_asc', label: tr('descriptionAZ')},
        {value: 'description_desc', label: tr('descriptionZA')},
        {value: 'notes_asc', label: tr('notesAZ')},
        {value: 'amount_desc', label: tr('highestAmount2')},
        {value: 'amount_asc', label: tr('lowestAmount2')},
        {value: 'paymentMethod_asc', label: tr('paymentMethodAZ')},
        {value: 'creditChannel_asc', label: tr('receivingChannelAZ')},
        {value: 'fiscal_desc', label: tr('taxRelatedFirst2')},
        {value: 'invoiceStatus_asc', label: tr('invoiceStatusAZ2')},
        {value: 'credited_desc', label: tr('receivedFirst')},
        {value: 'vatRate_desc', label: tr('highestVat')},
        // { value: 'createdAt_desc', label: 'Creazione recente' },
        // { value: 'updatedAt_desc', label: 'Aggiornamento recente' },
        // { value: 'id_desc', label: 'ID decrescente' },
        // { value: 'id_asc', label: 'ID crescente' }
    ];
    function dateLabel(value?: Date | null) {
        return value
            ? new Intl.DateTimeFormat(locale, {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                timeZone: 'UTC'
            }).format(value)
            : '-';
    }
    function mobileDateLabel(value?: Date | null) {
        return value
            ? new Intl.DateTimeFormat(locale, {
                day: 'numeric',
                month: 'short',
                timeZone: 'UTC'
            }).format(value).replace('.', '')
            : '-';
    }
    function formatDateTextInputLabel(value: string) {
        if (!value) return '';
        const [year, month, day] = value.split('-');
        if (!year || !month || !day) return value;
        const date = new Date(Number(year), Number(month) - 1, Number(day));
        const label = new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'long', year: 'numeric'}).format(date);
        return label.charAt(0).toUpperCase() + label.slice(1);
    }
    function formatMonthInputLabel(value: string) {
        if (!value) return '';
        const [year, month] = value.split('-');
        if (!year || !month) return value;
        const date = new Date(Number(year), Number(month) - 1, 1);
        const monthName = new Intl.DateTimeFormat(locale, {month: 'long'}).format(date);
        return `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${year}`;
    }
    function periodTotalsLabel({
                                   useFiscalPeriodFilter,
                                   billingPeriodFromFilter,
                                   billingPeriodToFilter,
                                   creditDateFromDefault,
                                   creditDateToDefault,
                               }: {
        useFiscalPeriodFilter: boolean;
        billingPeriodFromFilter: string;
        billingPeriodToFilter: string;
        creditDateFromDefault: string;
        creditDateToDefault: string;
    }) {
        if (useFiscalPeriodFilter) {
            if (billingPeriodFromFilter && billingPeriodToFilter && billingPeriodFromFilter !== billingPeriodToFilter) {
                return tr('taxPeriodTotalsFromTo', {v0: formatMonthInputLabel(billingPeriodFromFilter), v1: formatMonthInputLabel(billingPeriodToFilter)});
            }
            const value = billingPeriodFromFilter || billingPeriodToFilter;
            return value ? tr('taxPeriodTotals', {v0: formatMonthInputLabel(value)}) : tr('selectedTaxPeriodTotals');
        }

        if (creditDateFromDefault && creditDateToDefault && creditDateFromDefault !== creditDateToDefault) {
            return tr('overallTrendFromTo', {v0: formatDateTextInputLabel(creditDateFromDefault), v1: formatDateTextInputLabel(creditDateToDefault)});
        }
        const value = creditDateFromDefault || creditDateToDefault;
        return value ? tr('overallTrend', {v0: formatDateTextInputLabel(value)}) : tr('totalsForSelectedDates');
    }
    function formatPeriod(month: number, year: number) {
        const monthName = new Intl.DateTimeFormat(locale, {month: 'short'}).format(new Date(year, month - 1, 1));
        const normalized = monthName.charAt(0).toUpperCase() + monthName.slice(1).replace('.', '');
        return `${normalized} ${year}`;
    }
    function fiscalBadge(value: boolean) {
        const item = value ? fiscalStyles.yes : fiscalStyles.no;
        const label = value ? tr('tax2') : tr('nt');
        return <span className={`${badgeClass(item.className)} income-badge-compact`}>{label}</span>;
    }
    const current = await requireWorkspace('/incomes');
    const companyNow = civilDateInTimeZone(current.company.timeZone);
    const rawFilters = (await searchParams) ?? {};
    const filters = stripFlashRecord(rawFilters);
    const selectedYear = String(accountingYear(current));
    if (filters.dateQuick && !filters.dateYear) filters.dateYear = selectedYear;
    if (filters.billingPeriodQuick && !filters.billingPeriodYear) filters.billingPeriodYear = selectedYear;

    const currentQuery = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
        if (Array.isArray(value)) value.forEach(item => item && currentQuery.append(key, item));
        else if (value) currentQuery.set(key, value);
    });
    stripFlashSearchParams(currentQuery);
    if (currentQuery.has('pending')) redirect(`/incomes?${normalizeDashboardTaskParams('incomes', currentQuery)}`);
    const currentQueryString = currentQuery.toString();
    const listHref = `/incomes${currentQueryString ? `?${currentQueryString}` : ''}`;
    const mobileListQuery = new URLSearchParams(currentQuery);
    mobileListQuery.set('mobileList', '1');
    const returnTo = encodeURIComponent(`/incomes?${mobileListQuery}`);

    const [incomes, expensesForVat, banks, paymentMethods, salesChannels, customers] = await Promise.all([
        prisma.income.findMany({
            where: {workspaceId: current.workspace.id, companyId: current.company.id},
            include: {
                paymentMethodRef: true,
                creditBank: true,
                salesChannelRef: true,
                customer: true,
                credits: true,
                attachments: true, receiptLines: {orderBy: {position: 'asc'}}
            },
            orderBy: [{creditDate: 'desc'}, {id: 'desc'}]
        }),
        prisma.expense.findMany({where: {workspaceId: current.workspace.id, companyId: current.company.id}, include: {payments: true}, take: 5000}),
        prisma.bank.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.paymentMethod.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.incomeSalesChannel.findMany({where: {workspaceId: current.workspace.id}, orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]}),
        prisma.customer.findMany({where: {workspaceId: current.workspace.id}, orderBy: {businessName: 'asc'}})
    ]);
    const orderedBanks = orderBanks(banks);
    const incomePaymentMethods = orderPaymentMethods(paymentMethods, 'INCOME');
    const search = resolveIncomeSearch(filters, current.company.timeZone, new Date(), incomePaymentMethods, orderedBanks);
    const {
        dateYearFilter, useFiscalPeriodFilter, quickDateFilter, dateQuickSelectorValue,
        creditDateFromDefault, creditDateToDefault, quickBillingPeriodFilter, creditDateFromFilter,
        creditDateToFilter, billingPeriodFromFilter, billingPeriodToFilter, hasBillingPeriodRange,
        salesChannelFilter, amountFilterRaw, paymentMethodFilter, creditChannelFilter,
        customerQuickFilter, fiscalFilter, invoiceStatusFilter, invoiceStatusModeFilter,
        vatRateFilter, dueDateFromFilter, dueDateToFilter, orderDateFromFilter,
        orderDateToFilter, creditStatusFilter, billingPeriodFromKey, billingPeriodToKey
    } = search;

    const totalsFilterHref = (extraFilters: Record<string, string>) => {
        const query = new URLSearchParams(linkedListContextEntries(filters));
        if (quickDateFilter === 'all') query.set('dateQuick', 'all');
        if (search.receiptsOnly) query.set('incomeType', 'receipts');
        if (useFiscalPeriodFilter) {
            if (billingPeriodFromFilter) query.set('billingPeriodFrom', billingPeriodFromFilter);
            if (billingPeriodToFilter) query.set('billingPeriodTo', billingPeriodToFilter);
        } else if (quickDateFilter) {
            query.set('dateQuick', quickDateFilter);
            if (dateYearFilter) query.set('dateYear', dateYearFilter);
        } else {
            if (creditDateFromDefault) query.set('creditDateFrom', creditDateFromDefault);
            if (creditDateToDefault) query.set('creditDateTo', creditDateToDefault);
        }
        Object.entries(extraFilters).forEach(([key, value]) => {
            if (value) query.set(key, value);
        });
        query.set('mobileList', '1');
        const queryString = query.toString();
        return `/incomes${queryString ? `?${queryString}` : ''}`;
    };
    const fiscalTotalsHref = totalsFilterHref({fiscal: 'yes'});
    const nonFiscalTotalsHref = totalsFilterHref({fiscal: 'no'});
    const invoicesNotSentHref = totalsFilterHref({invoiceStatus: 'NON_INVIATA'});
    const reportMonth = reportMonthFromRange(
        billingPeriodFromFilter,
        billingPeriodToFilter,
        creditDateFromDefault,
        creditDateToDefault
    );
    const monthlyReportHref = reportMonth
        ? `/months/${reportMonth.year}/${reportMonth.month}?returnTo=${encodeURIComponent(listHref)}`
        : null;

    const periodIncomes = incomes.filter(income => matchesIncomeSearchPeriod(income, search));

    const filteredIncomes = periodIncomes.filter(record => matchesIncomeSearch(record, search));

    const summarizeIncomes = (list: typeof incomes) => list.reduce((acc, income) => {
        const amount = Number(income.amount.toString());
        const vatRate = Number(income.vatRate.toString());
        const vatDebt = incomeVatAmount(income);
        acc.total += amount;
        const credited = income.credits.reduce((sum, credit) => sum + Number(credit.amount), 0);
        acc.uncredited += Math.max(0, amount - credited);
        acc.vatDebt += vatDebt;
        if (income.isFiscal) {
            acc.fiscal += incomeFiscalAmount(income);
            acc.taxable += incomeFiscalAmount(income) - vatDebt;
            if (income.invoiceStatus !== 'EMESSA') acc.invoicesNotSent += 1;
        }
        acc.nonFiscal += amount - incomeFiscalAmount(income);
        return acc;
    }, {total: 0, uncredited: 0, fiscal: 0, nonFiscal: 0, taxable: 0, vatDebt: 0, invoicesNotSent: 0});

    const totals = summarizeIncomes(filteredIncomes);
    const receiptSummary = search.receiptsOnly ? summarizeIncomeReceipts(filteredIncomes, current.company.timeZone) : null;
    const {standardIncomes: standardFilteredIncomes, cashRegisterGroups} = prepareIncomeList(filteredIncomes);
    const totalsPeriodLabel = periodTotalsLabel({
        useFiscalPeriodFilter,
        billingPeriodFromFilter,
        billingPeriodToFilter,
        creditDateFromDefault,
        creditDateToDefault
    });
    const flashMessages = {
        savedMessages: {
            created: tr('incomeCreated'),
            updated: tr('incomeUpdated'),
            deleted: tr('incomeRemoved'),
            bulk_updated: tr('incomeUpdated2'),
            bulk_deleted: tr('incomeRemoved2'),
            bulk_copied: tr('incomeCopied')
        },
        errorMessages: {
            export_empty: tr('noRecordsToExportForThisSearch'),
            export_failed: tr('exportFailedTryAgain'),
            invalid: tr('checkTheIncomeFields'),
            invalid_bulk_dates: tr('updateFailedCheckTheOrderAndDue2'),
            invalid_bulk_customer: tr('selectAValidCustomerOnlyStandardIncome'),
            invalid_bulk_sales_channel: tr('selectAValidSalesChannelOnlyStandard'),
            invalid_bulk_accounting: tr('updateFailedCheckTheTaxAndAccounting'),
            invalid_bulk_records: tr('bulkEditingIsAvailableOnlyForStandard'),
            proforma_vat: tr('editTaxTreatmentAndVatForEach'),
            invalid_bulk_copy_options: tr('copyFailedCheckDateAndIncomingPayment'),
            invalid_attachment: tr('invalidAttachmentUsePdfJpgPngWebp'),
            not_found: tr('incomeNotFound'),
            in_use: tr('thisIncomeIsLinkedToOtherTransactions')
        }
    };

    const incomesBySalesChannel = Array.from(filteredIncomes.reduce((map, income) => {
        const salesChannel = income.salesChannelRef.name;
        const code = String(salesChannel).split(/\s+/).map(part => part[0]).join('').slice(0, 6).toUpperCase() || 'CAN';
        const current = map.get(salesChannel) ?? {name: salesChannel, code, total: 0};
        current.total += Number(income.amount.toString());
        map.set(salesChannel, current);
        return map;
    }, new Map<string, { name: string; code: string; total: number }>()).values()).sort((a, b) => b.total - a.total);

    const incomesByFiscalStatus = Array.from(filteredIncomes.reduce((map, income) => {
        for (const [name, code, amount] of [[tr('declared'), 'FISC', incomeFiscalAmount(income)], [tr('undeclared2'), 'NFISC', Number(income.amount) - incomeFiscalAmount(income)]] as const) {
            if (!amount) continue;
            const key = `${code}-${name}`;
            const current = map.get(key) ?? {name, code, total: 0};
            current.total += amount;
            map.set(key, current);
        }
        return map;
    }, new Map<string, { name: string; code: string; total: number }>()).values()).sort((a, b) => b.total - a.total);

    let recoverableExpenseVat: number | null = null;
    if (hasBillingPeriodRange) {
        recoverableExpenseVat = expensesForVat.reduce((sum, expense) => {
            if (!matchesBillingPeriod(expense.month, expense.year, billingPeriodFromKey, billingPeriodToKey)) return sum;
            const amount = Number(expense.amount.toString());
            const paid = Math.min(amount, expense.payments.reduce((partial, payment) => partial + Number(payment.amount.toString()), 0));
            if (expense.expenseType === 'VAT_SETTLEMENT') return sum + paid;
            if (!expense.isDeclared) return sum;
            const vatRate = Number(expense.vatRate.toString());
            return sum + vatAmountFromGross(paid, vatRate);
        }, 0);
    }
    const residualVatDebt = recoverableExpenseVat === null ? null : totals.vatDebt - recoverableExpenseVat;

    const activeFilterItems = [
        search.accountingYearFilter && {label: tr('accountingYear'), value: search.accountingYearFilter},
        search.customerIdFilter !== null && {label: tr('customer'), value: customers.find(item => item.id === search.customerIdFilter)?.businessName ?? `#${search.customerIdFilter}`},
        orderDateFromFilter && {label: tr('orderDateFrom'), value: formatDateInputLabel(orderDateFromFilter)},
        orderDateToFilter && {label: tr('orderDateTo'), value: formatDateInputLabel(orderDateToFilter)},
        creditDateFromDefault && {label: quickDateFilter ? tr('orderDateFrom') : tr('receiptDateFrom'), value: formatDateInputLabel(creditDateFromDefault)},
        creditDateToDefault && {label: quickDateFilter ? tr('orderDateTo') : tr('receiptDateTo'), value: formatDateInputLabel(creditDateToDefault)},
        billingPeriodFromFilter && {label: tr('billingPeriodFrom'), value: billingPeriodFromFilter},
        billingPeriodToFilter && {label: tr('billingPeriodTo'), value: billingPeriodToFilter},
        salesChannelFilter && {label: tr('salesChannel'), value: salesChannelFilter},
        search.receiptsOnly && {label: tr('incomeType'), value: tr('receiptsOnly')},
        amountFilterRaw && {label: tr('amount'), value: amountFilterRaw},
        paymentMethodFilter && {label: tr('paymentMethod'), value: paymentMethodFilter},
        creditChannelFilter && {label: tr('receivingChannel'), value: creditChannelFilter},
        customerQuickFilter && {label: tr('searchIncome'), value: inputDefault(filters, 'customerQuick')},
        fiscalFilter && {label: tr('taxRelated'), value: fiscalFilter === 'yes' ? tr('yes') : tr('no')},
        (invoiceStatusFilter || invoiceStatusModeFilter) && {
            label: tr('invoiceStatus'),
            value: optionLabel(invoiceStatusOptions, invoiceStatusFilter || invoiceStatusModeFilter)
        },
        vatRateFilter && {label: tr('vat'), value: `${vatRateFilter}%`},
        dueDateFromFilter && {label: tr('dueDateFrom'), value: formatDateInputLabel(dueDateFromFilter)},
        dueDateToFilter && {label: tr('dueDateTo'), value: formatDateInputLabel(dueDateToFilter)},
        creditStatusFilter && {label: tr('receiptStatus'), value: creditStatusFilter === 'not_complete' ? tr('withOutstandingIncome') : creditStatusFilter.replaceAll('_', ' ')}
    ].filter(Boolean) as Array<{ label: string; value: string }>;

    const mobileSort = inputDefault(filters, 'mobileSort') || incomeMobileSortOptions[0].value;
    const listResultCount = receiptSummary?.count ?? standardFilteredIncomes.length + cashRegisterGroups.length;
    const mobileSortedIncomes = [...standardFilteredIncomes].sort((a, b) => {
        const billingA = ((a.billingYear ?? 0) * 100) + (a.billingMonth ?? 0);
        const billingB = ((b.billingYear ?? 0) * 100) + (b.billingMonth ?? 0);
        const paymentA = a.paymentMethodRef.name;
        const paymentB = b.paymentMethodRef.name;
        const creditA = a.creditBank.name;
        const creditB = b.creditBank.name;

        switch (mobileSort) {
            case 'orderDate_desc':
                return compareDate(a.orderDate ?? a.creditDate, b.orderDate ?? b.creditDate, 'desc');
            case 'orderDate_asc':
                return compareDate(a.orderDate ?? a.creditDate, b.orderDate ?? b.creditDate, 'asc');
            case 'creditDate_asc':
                return compareDate(a.creditDate, b.creditDate, 'asc');
            case 'billingPeriod_desc':
                return compareNumber(billingA, billingB, 'desc');
            case 'billingPeriod_asc':
                return compareNumber(billingA, billingB, 'asc');
            case 'salesChannel_asc':
                return compareText(a.salesChannelRef.name, b.salesChannelRef.name, 'asc');
            case 'salesChannel_desc':
                return compareText(a.salesChannelRef.name, b.salesChannelRef.name, 'desc');
            case 'description_asc':
                return compareText(a.description, b.description, 'asc');
            case 'description_desc':
                return compareText(a.description, b.description, 'desc');
            case 'notes_asc':
                return compareText(a.notes, b.notes, 'asc');
            case 'amount_desc':
                return compareNumber(a.amount, b.amount, 'desc');
            case 'amount_asc':
                return compareNumber(a.amount, b.amount, 'asc');
            case 'paymentMethod_asc':
                return compareText(paymentA, paymentB, 'asc');
            case 'creditChannel_asc':
                return compareText(creditA, creditB, 'asc');
            case 'fiscal_desc':
                return compareNumber(Number(a.isFiscal), Number(b.isFiscal), 'desc');
            case 'invoiceStatus_asc':
                return compareText(a.invoiceStatus, b.invoiceStatus, 'asc');
            case 'credited_desc':
                return compareNumber(Number(a.isCredited), Number(b.isCredited), 'desc');
            case 'vatRate_desc':
                return compareNumber(a.vatRate, b.vatRate, 'desc');
            case 'createdAt_desc':
                return compareDate(a.createdAt, b.createdAt, 'desc');
            case 'updatedAt_desc':
                return compareDate(a.updatedAt, b.updatedAt, 'desc');
            case 'id_desc':
                return compareNumber(a.id, b.id, 'desc');
            case 'id_asc':
                return compareNumber(a.id, b.id, 'asc');
            default:
                return compareDate(a.creditDate, b.creditDate, 'desc');
        }
    });

    return <div className="grid income-page-content">
        <div className="toolbar-card">
            <div>
                <h2>{tr('income4')}</h2><p className="muted">{tr('manageTaxableAndNonTaxableIncome')}</p>

            </div>
            <div className="toolbar-actions income-page-toolbar-actions">
                {/*<Link className="btn btn-lg btn-default" href="/incomes/credits">Accrediti</Link>*/}
                <Link className="btn btn-lg btn-secondary" href="/recurring-incomes">
                    <span className="btn-icon" aria-hidden="true">↻</span>
                    <span className="hidden-xs-up">{tr('recurring2')}</span>
                    <span className="hidden-xs-down">{tr('recurringIncome')}</span>
                </Link>
                <button className="btn btn-lg btn-primary income-add-btn" type="button" data-income-new>
                    <span className="btn-icon btn-icon-add">＋</span>{tr('enterIncome')}
                </button>
            </div>
        </div>

        <ActionFeedbackBanner
            searchParams={rawFilters}
            savedMessages={flashMessages.savedMessages}
            errorMessages={flashMessages.errorMessages}
            defaultSavedMessage={tr('operationCompleted')}
            defaultErrorMessage={tr('unableToCompleteTheOperation')}
        />

        <MobileRecordViews kind="income" title={tr('incomeList')} count={listResultCount} summary={<>

        <div className="card record-list-card">
            <div className="mobile-page-title income-mobile-page-title">
                <h2>{tr('income4')}</h2><p className="muted">{tr('manageTaxableAndNonTaxableIncome')}</p>

            </div>
            <div className="filter-drawer-wrapper period-filter-drawer-wrapper">
                <IncomeFiltersDrawer
                    filters={filters}
                    quickDateFilter={quickDateFilter}
                    creditDateFromDefault={creditDateFromDefault}
                    creditDateToDefault={creditDateToDefault}
                    quickBillingPeriodFilter={quickBillingPeriodFilter}
                    billingPeriodFromFilter={billingPeriodFromFilter}
                    billingPeriodToFilter={billingPeriodToFilter}
                    banks={orderedBanks.map(bank => ({id: bank.id, name: bank.name, icon: bank.icon}))}
                    paymentMethods={incomePaymentMethods.map(method => ({
                        id: method.id,
                        name: method.name,
                        icon: method.icon
                    }))}
                    salesChannels={salesChannels}
                />
            </div>
            <IncomeTrendSelectors
                years={quickPeriodYears(incomes, companyNow.getFullYear(), item => useFiscalPeriodFilter ? item.billingYear : item.orderDate?.getUTCFullYear())}
                dateQuick={dateQuickSelectorValue}
                dateYear={dateYearFilter || selectedYear}
                useFiscalPeriodFilter={useFiscalPeriodFilter}
                billingPeriodQuick={quickBillingPeriodFilter}
                billingPeriodYear={inputDefault(filters, 'billingPeriodYear') || selectedYear}
            />

            <section className="record-top-summary" aria-labelledby="income-top-summary-title">
                <div className="card-heading-row">
                    <div>
                        <div className="info-title-row"><h2 id="income-top-summary-title">{totalsPeriodLabel}</h2><InfoHint compactOnly title={tr('incomeSummary')}>{tr('summaryOfIncomeMatchingTheCurrentFilters')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('summaryOfIncomeMatchingTheCurrentFilters')}</p>
                    </div>
                    {/*{monthlyReportHref ? <Link className="btn btn-lg btn-secondary" href={monthlyReportHref}>*/}
                    {/*    <span className="btn-icon" aria-hidden="true">*/}
                    {/*        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"*/}
                    {/*             strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">*/}
                    {/*            <rect x="3" y="5" width="18" height="16" rx="2"/>*/}
                    {/*            <path d="M16 3v4M8 3v4M3 10h18"/>*/}
                    {/*            <path d="M8 14h2M14 14h2M8 17h2M14 17h2"/>*/}
                    {/*        </svg>*/}
                    {/*    </span>*/}
                    {/*    <span>Report mensile</span>*/}
                    {/*</Link> : null}*/}
                </div>
                <div className={`record-top-summary-grid income-summary-grid${receiptSummary ? ' is-receipts' : ''}`}>
                    <div className="record-top-summary-item is-primary">
                        <span>{tr('totalIncome')}</span>
                        <strong className={moneyTone(totals.total)}>{euro(totals.total, locale)}</strong>
                    </div>
                    <Link className="record-top-summary-item" href={fiscalTotalsHref}>
                        <span>{tr('taxableSales')}</span>
                        <strong className={moneyTone(totals.fiscal)}>{euro(totals.fiscal, locale)}</strong>
                    </Link>
                    <div className="record-top-summary-item">
                        <span>{tr('taxableAmount')}</span>
                        <strong className={moneyTone(totals.taxable)}>{euro(totals.taxable, locale)}</strong>
                    </div>
                    <Link className="record-top-summary-item" href={nonFiscalTotalsHref}>
                        <span>{tr('nonTaxableIncome')}</span>
                        <strong className={moneyTone(totals.nonFiscal)}>{euro(totals.nonFiscal, locale)}</strong>
                    </Link>
                    {receiptSummary ? <>
                        <div className="record-top-summary-item"><span>{tr('receipts')}</span><strong>{receiptSummary.count}</strong></div>
                        <div className="record-top-summary-item"><span>{tr('averageReceipt')}</span><strong>{euro(receiptSummary.average, locale)}</strong></div>
                        <div className="record-top-summary-item"><span>{tr('bestDay')}</span><strong>{receiptSummary.bestDay
                            ? new Date(`${receiptSummary.bestDay}T12:00:00Z`).toLocaleDateString(locale, {day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC'}) : '—'}</strong></div>
                    </> : <>
                    <div className="record-top-summary-item">
                        <span>{tr('notYetReceived')}</span>
                        <strong className={moneyTone(totals.uncredited)}>{euro(totals.uncredited, locale)}</strong>
                    </div>
                    <Link className={`record-top-summary-item ${totals.invoicesNotSent > 0 ? 'is-warning' : ''}`}
                          href={invoicesNotSentHref}>
                        <span>{tr('unsentInvoices')}</span>
                        <strong>{totals.invoicesNotSent}</strong>
                    </Link>
                    </>}
                </div>
            </section>

            {activeFilterItems.length ? <div className="recurring-active-filters">
                <div>
                    <span className="recurring-active-filters-title">{tr('activeFilters')}</span>
                    <div className="recurring-active-filter-tags">
                        {activeFilterItems.map(item =>
                            <span className="badge" key={`${item.label}-${item.value}`}><strong>{item.label}:</strong> {item.value}</span>)}
                    </div>
                </div>
                <RecordFiltersReset href={resetRecordListHref('/incomes', filters, false)}/>
            </div> : null}

            <button type="button" className="btn btn-lg btn-primary income-mobile-summary-add" data-income-new>
                <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>{tr('addIncome')}
            </button>

            {/*<div className="record-summary-chart">*/}
            {/*    <IncomePieBreakdownChart title="Incassi per canale di vendita" data={incomesBySalesChannel}/>*/}
            {/*</div>*/}
        </div>
        </>}>
        <div className="card record-list-card record-list-grid">
            <div className="list-heading recurring-list-heading mobile-record-list-header">
                <div>
                    <h2>{tr('incomeList')}</h2>
                    <p className="muted record-list-results-summary">
                        <span>{tr('resultsShown')} {listResultCount}</span>
                    </p>
                </div>
                <MobileRecordCloseButton/>
            </div>

            <div className="income-list-type-switch"><IncomeTypeSwitch filter="fiscal"/><IncomeTypeSwitch/></div>
            <LiveSearch name="customerQuick" label={tr('searchIncome')} placeholder={tr('customerOrDescription')}/>

            <script dangerouslySetInnerHTML={{
                __html: `
                document.addEventListener('click', function(event) {
                  const row = event.target.closest && event.target.closest('[data-row-href]');
                  if (!row) return;
                  if (window.matchMedia && !window.matchMedia('(min-width: 761px)').matches) return;
                  if (event.target.closest('a, button, input, select, textarea, label, summary, details')) return;
                  const href = row.getAttribute('data-row-href');
                  if (href) window.location.href = href;
                });
                document.addEventListener('keydown', function(event) {
                  if (event.key !== 'Enter' && event.key !== ' ') return;
                  const row = event.target && event.target.matches && event.target.matches('[data-row-href]') ? event.target : null;
                  if (!row) return;
                  if (window.matchMedia && !window.matchMedia('(min-width: 761px)').matches) return;
                  event.preventDefault();
                  const href = row.getAttribute('data-row-href');
                  if (href) window.location.href = href;
                });

                (() => {
                  const quick = document.getElementById('incomeBillingPeriodQuick');
                  const from = document.getElementById('incomeBillingPeriodFrom');
                  const to = document.getElementById('incomeBillingPeriodTo');
                  if (!quick || !from || !to) return;
                  const computeRange = (value) => {
                    if (value === 'all') return {from: '', to: ''};
                    const now = new Date(); const y = now.getFullYear(); const m = now.getMonth();
                    const fmt = (year, monthIndex) => { const date = new Date(year, monthIndex, 1); return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0'); };
                    const currentQuarter = Math.floor(m / 3);
                    const monthMatch = String(value).match(/^month_(\d{2})$/);
                    const quarterMatch = String(value).match(/^quarter_(\d)$/);
                    if (value === 'last_30_days' || value === 'last_90_days') { const days = value === 'last_30_days' ? 30 : 90; const start = new Date(y, m, now.getDate() - (days - 1)); return { from: fmt(start.getFullYear(), start.getMonth()), to: fmt(y, m) }; }
                    if (monthMatch) { const selectedMonth = Number(monthMatch[1]) - 1; return { from: fmt(y, selectedMonth), to: fmt(y, selectedMonth) }; }
                    if (quarterMatch) { const quarter = Number(quarterMatch[1]) - 1; return { from: fmt(y, quarter * 3), to: fmt(y, quarter * 3 + 2) }; }
                    if (value === 'previous_month') return { from: fmt(y, m - 1), to: fmt(y, m - 1) };
                    if (value === 'current_quarter') return { from: fmt(y, currentQuarter * 3), to: fmt(y, currentQuarter * 3 + 2) };
                    if (value === 'previous_quarter') return currentQuarter > 0 ? { from: fmt(y, (currentQuarter - 1) * 3), to: fmt(y, (currentQuarter - 1) * 3 + 2) } : { from: fmt(y - 1, 9), to: fmt(y - 1, 11) };
                    if (value === 'year_to_date') return { from: fmt(y, 0), to: fmt(y, 11) };
                    if (value === 'this_month') return { from: fmt(y, m), to: fmt(y, m) };
                    return null;
                  };
                  quick.addEventListener('change', () => { const range = computeRange(quick.value); if (!range) return; from.value = range.from; to.value = range.to; ['creditDateFrom','creditDateTo','incomeDateQuick'].forEach(id => { const field = document.getElementById(id); if (field) field.value = ''; }); });
                  [from, to].forEach((field) => field.addEventListener('change', () => { quick.value = ''; ['creditDateFrom','creditDateTo','incomeDateQuick'].forEach(id => { const f = document.getElementById(id); if (f) f.value = ''; }); }));
                })();
                document.addEventListener('submit', function(event) { const form = event.target; if (form && form.classList && form.classList.contains('confirm-delete-form')) { const message = form.getAttribute('data-confirm') || 'Confermi la rimozione?'; if (!confirm(message)) event.preventDefault(); } });
                (() => {
                  const quick = document.getElementById('incomeDateQuick');
                  const from = document.getElementById('creditDateFrom');
                  const to = document.getElementById('creditDateTo');
                  if (!quick || !from || !to) return;
                  const computeRange = (value) => {
                    if (value === 'all') return {from: '', to: ''};
                    const now = new Date(); const y = now.getFullYear(); const m = now.getMonth();
                    const fmt = (date) => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
                    const fiscalQuarterRange = (yy, quarter) => ({ from: fmt(new Date(yy, quarter * 3, 1)), to: fmt(new Date(yy, quarter * 3 + 3, 0)) });
                    const currentQuarter = Math.floor(m / 3);
                    const monthMatch = String(value).match(/^month_(\d{2})$/);
                    const quarterMatch = String(value).match(/^quarter_(\d)$/);
                    if (value === 'last_30_days' || value === 'last_90_days') { const days = value === 'last_30_days' ? 30 : 90; return { from: fmt(new Date(y, m, now.getDate() - (days - 1))), to: fmt(now) }; }
                    if (monthMatch) { const selectedMonth = Number(monthMatch[1]) - 1; return { from: fmt(new Date(y, selectedMonth, 1)), to: fmt(new Date(y, selectedMonth + 1, 0)) }; }
                    if (quarterMatch) return fiscalQuarterRange(y, Number(quarterMatch[1]) - 1);
                    if (value === 'previous_month') return { from: fmt(new Date(y, m - 1, 1)), to: fmt(new Date(y, m, 0)) };
                    if (value === 'two_months_ago') return { from: fmt(new Date(y, m - 2, 1)), to: fmt(new Date(y, m - 1, 0)) };
                    if (value === 'current_quarter') return fiscalQuarterRange(y, currentQuarter);
                    if (value === 'last_quarter') return currentQuarter > 0 ? fiscalQuarterRange(y, currentQuarter - 1) : fiscalQuarterRange(y - 1, 3);
                    if (value === 'year_to_date') return { from: fmt(new Date(y, 0, 1)), to: fmt(new Date(y, 11, 31)) };
                    if (value === 'this_month') return { from: fmt(new Date(y, m, 1)), to: fmt(new Date(y, m + 1, 0)) };
                    return null;
                  };
                  quick.addEventListener('change', () => { const range = computeRange(quick.value); if (!range) return; from.value = ''; to.value = ''; ['incomeBillingPeriodFrom','incomeBillingPeriodTo','incomeBillingPeriodQuick'].forEach(id => { const field = document.getElementById(id); if (field) field.value = ''; }); });
                  [from, to].forEach((field) => field.addEventListener('change', () => { quick.value = ''; ['incomeBillingPeriodFrom','incomeBillingPeriodTo','incomeBillingPeriodQuick'].forEach(id => { const f = document.getElementById(id); if (f) f.value = ''; }); }));
                  ['incomeBillingPeriodFrom','incomeBillingPeriodTo','incomeBillingPeriodQuick'].forEach((id) => { const field = document.getElementById(id); if (field) field.addEventListener('change', () => { ['creditDateFrom','creditDateTo','incomeDateQuick'].forEach(otherId => { const other = document.getElementById(otherId); if (other) other.value = ''; }); }); });
                })();
              `
            }}/>

            <IncomeListViews
                searchExport
                individualReceipts={search.receiptsOnly}
                mobileSort={mobileSort}
                monthGrouping={!isSingleMonthRange(
                    useFiscalPeriodFilter ? billingPeriodFromFilter : creditDateFromDefault,
                    useFiscalPeriodFilter ? billingPeriodToFilter : creditDateToDefault
                )}
                timeZone={current.company.timeZone}
                incomes={standardFilteredIncomes}
                mobileIncomes={mobileSortedIncomes}
                receipts={filteredIncomes.filter(income => income.incomeType === 'CASH_REGISTER' && income.creditDate).map(income => ({
                    id: income.id, groupKey: incomeCashRegisterGroupKey(income), recurringIncomeId: income.recurringIncomeId,
                    description: income.description, amount: Number(income.amount), creditDate: income.creditDate!.toISOString(),
                    isFiscal: income.isFiscal, mixed: income.isFiscal && Number(income.receiptFiscalAmount ?? income.amount) < Number(income.amount),
                    vatLabel: [...new Set(income.receiptLines.filter(line => line.isFiscal).map(line => `${line.vatRate}%`))].join(' / ') || `${income.vatRate}%`,
                    salesChannel: income.salesChannelRef.name, salesChannelIcon: income.salesChannelRef.icon, paymentMethod: income.paymentMethodRef.name, paymentMethodIcon: income.paymentMethodRef.icon,
                }))}
                cashRegisterGroups={cashRegisterGroups}
                returnTo={returnTo}
                filterAction={<IncomeFiltersDrawer
                    filters={filters}
                    quickDateFilter={quickDateFilter}
                    creditDateFromDefault={creditDateFromDefault}
                    creditDateToDefault={creditDateToDefault}
                    quickBillingPeriodFilter={quickBillingPeriodFilter}
                    billingPeriodFromFilter={billingPeriodFromFilter}
                    billingPeriodToFilter={billingPeriodToFilter}
                    banks={orderedBanks.map(bank => ({id: bank.id, name: bank.name, icon: bank.icon}))}
                    paymentMethods={incomePaymentMethods.map(method => ({
                        id: method.id,
                        name: method.name,
                        icon: method.icon
                    }))}
                    salesChannels={salesChannels}
                    listAction
                />}
                banks={orderedBanks.map(bank => ({
                    id: bank.id,
                    name: bank.name,
                    icon: bank.icon,
                    isFallback: bank.isFallback, isPrimary: bank.id === current.company.primaryBankId
                }))}
                paymentMethods={incomePaymentMethods.map(method => ({
                    id: method.id,
                    name: method.name,
                    icon: method.icon,
                    kind: method.kind,
                    isFallback: method.isFallback,
                    isIncomeDefault: method.isIncomeDefault
                }))}
                salesChannels={salesChannels}
                customers={customers}
                initialOpen={inputDefault(filters, 'new') === '1'}
                emptyMessage={tr('noIncomeMatchesTheSelectedFilters')}
            />
        </div>
        </MobileRecordViews>
        {/*<div className="card record-list-card">*/}
        {/*  <div className="charts-grid">*/}
        {/*    <IncomePieBreakdownChart title="Entrate per canale di vendita" data={incomesBySalesChannel} />*/}
        {/*    <IncomeBreakdownChart title="Grafico entrate dichiarate" description="Distribuzione degli incassi fiscali e non fiscali sui risultati filtrati." data={incomesByFiscalStatus} />*/}
        {/*  </div>*/}
        {/*</div>*/}
    </div>;
}
