import {accountingYear} from '@/lib/accounting-year';
import {getTranslations, getLocale} from 'next-intl/server';
import {useTranslations, useLocale} from 'next-intl';
import RecordFiltersReset from '@/components/RecordFiltersReset';
import {linkedListContextEntries, resetRecordListHref} from '@/lib/linked-record-list';
import {resolveExpenseSearch, matchesExpenseSearch, inputDefault, fiscalQuarterRange, matchesBillingPeriod, matchesIsoDate} from '@/lib/expenses-search';
import InfoHint from '@/components/InfoHint';
import ExpenseNewTriggerButton from '@/components/ExpenseNewTriggerButton';
import MobileRecordViews, {MobileRecordCloseButton} from '@/components/MobileRecordViews';
import {isSingleMonthRange} from '@/lib/list-month-groups';
import {normalizeDashboardTaskParams} from '@/lib/dashboard-tasks';
import {redirect} from 'next/navigation';
import Link from 'next/link';
import {prisma} from '@/lib/prisma';
import {euro, moneyTone} from '@/lib/money';
import NewExpensePanel from '@/components/NewExpensePanel';
import ExpensesList from '@/components/ExpensesList';
import {expenseResidualAmount, isExpensePastDue} from '@/lib/expense-calculations';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import ExpenseFiltersDrawer from '@/components/ExpenseFiltersDrawer';
import {quickPeriodYears} from '@/lib/period-selector';
import ExpenseTrendSelectors from '@/components/ExpenseTrendSelectors';
import {requireWorkspace} from '@/lib/auth';
import {calendarDateInput, civilDateInTimeZone} from '@/lib/company-time';
import {orderBanks, orderExpenseCategories, orderPaymentMethods} from '@/lib/workspace-defaults';
import {stripFlashRecord, stripFlashSearchParams} from '@/lib/flash';
import {isExpenseInvoiceNotReceived} from '@/lib/expense-invoice';
import {compareDate, compareNumber, compareText} from '@/lib/mobile-sort';
import LiveSearch from '@/components/LiveSearch';
import {expenseAffectsFiscalAccounting, expenseAffectsFiscalProfit} from '@/lib/reports';
import {matchesExpenseMerchantSearch, matchesExpenseQuickSearch, matchesExpenseType} from '@/lib/expense-list-filters';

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

function optionLabel(options: Array<string[]>, value: string) {
    return options.find(option => option[0] === value)?.[1] ?? value;
}

type ExpenseCategoryDatum = { name: string; code: string; total: number; residual: number };

const expensePieChartColors = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0f766e', '#db2777', '#64748b'];

function ExpenseCategoryColumnChart({data, total}: { data: ExpenseCategoryDatum[]; total: number }) {
    const tr = useTranslations('records');
    const locale = useLocale();
    const groupedData = total ? data.reduce((items, item) => {
        const percentage = (item.total / total) * 100;
        if (percentage >= 5) return [...items, item];
        const other = items.find(entry => entry.code === 'ALTRO');
        if (other) {
            other.total += item.total;
            other.residual += item.residual;
            return items;
        }
        return [...items, {name: 'ALTRO', code: 'ALTRO', total: item.total, residual: item.residual}];
    }, [] as ExpenseCategoryDatum[]).sort((a, b) => b.total - a.total) : data;
    const max = Math.max(...groupedData.map(item => item.total), 0);

    return <div className="expense-column-panel" aria-label={tr('barChartOfExpenseCategories')}>
        <div className="expense-column-heading">
            <div>
                <div className="info-title-row"><h2>{tr('topCategories')}</h2><InfoHint compactOnly title={tr('expensesByCategory')}>{tr('barsShowTotalSpendingInTheFiltered')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('barsShowTotalSpendingInTheFiltered')}</p>
            </div>
        </div>
        {groupedData.length ? <div className="expense-column-chart">
            {groupedData.map(item => {
                const height = max ? Math.max((item.total / max) * 100, 7) : 0;
                const residualHeight = item.total ? Math.min((item.residual / item.total) * 100, 100) : 0;
                const percentage = total ? (item.total / total) * 100 : 0;
                return <div className="expense-column" key={`${item.code}-${item.name}`} title={`${item.name}: ${euro(item.total, locale)} - residuo ${euro(item.residual, locale)}`}>
                    <div className="expense-column-plot">
            <span className="expense-column-bar" style={{height: `${height}%`}}>
              {item.residual > 0 ?
                  <span className="expense-column-residual" style={{height: `${residualHeight}%`}}/> : null}
            </span>
                    </div>
                    <strong>{item.code}</strong>
                    <small>{percentage.toFixed(0)}%</small>
                </div>;
            })}
        </div> : <p className="muted">{tr('noExpensesInTheFilteredResults')}</p>}
    </div>;
}

// function ExpenseCategoryPieChart({data}: { data: ExpenseCategoryDatum[] }) {
//     const total = data.reduce((sum, item) => sum + item.total, 0);
//     const orderedData = [...data].sort((a, b) => b.total - a.total);
//     const groupedData = orderedData.length > 5
//         ? [...orderedData.slice(0, 4), orderedData.slice(4).reduce((other, item) => ({
//             name: 'Altre categorie',
//             code: 'ALTRO',
//             total: other.total + item.total,
//             residual: other.residual + item.residual
//         }), {name: 'Altre categorie', code: 'ALTRO', total: 0, residual: 0})]
//         : orderedData;
//
//     return <section className="category-chart-card category-pie-chart summary-composition-card">
//         <div className="card-heading-row">
//             <div>
//                 <h2>Composizione delle spese</h2>
//                 <p className="muted">Peso delle categorie sul totale filtrato.</p>
//             </div>
//         </div>
//         {groupedData.length && total > 0 ? <div className="composition-pie-legend summary-composition-list"
//                                                   aria-label="Composizione delle spese per categoria">
//                 {groupedData.map((item, index) => {
//                     const percentage = total ? (item.total / total) * 100 : 0;
//                     return <div className="composition-pie-row-wrap" key={`${item.code}-${item.name}`}>
//                         <div className="composition-pie-legend-row">
//                             <span className="composition-pie-dot" style={{background: expensePieChartColors[index % expensePieChartColors.length]}}/>
//                             <div><strong className="hidden-mobile">{item.code}</strong><span>{item.name}</span></div>
//                             <div className="justify-end">
//                                 <strong className={moneyTone(item.total)}>{chartEuro(item.total)}</strong>
//                                 <strong className="text-accent">{percentage.toFixed(1)}%</strong>
//                             </div>
//                         </div>
//                         <div className="composition-pie-bar-track">
//                             <div className="composition-pie-bar" style={{
//                                 width: `${percentage.toFixed(1)}%`,
//                                 background: expensePieChartColors[index % expensePieChartColors.length]
//                             }}/>
//                         </div>
//                     </div>;
//                 })}
//         </div> : <p className="muted">Nessuna spesa presente nei risultati filtrati.</p>}
//     </section>;
// }

function expenseSupplierName(expense: { expenseType?: string; taxAuthority?: {name: string} | null; supplier?: { businessName: string } | null; merchant?: string | null }) {
    if (expense.expenseType === 'TAX_CONTRIBUTION') return expense.taxAuthority?.name ?? expense.merchant ?? '';
    return expense.supplier?.businessName ?? expense.merchant ?? '';
}

function vatAmountFromGross(amount: number, vatRate: number) {
    if (!vatRate) return 0;
    return amount * (vatRate / (100 + vatRate));
}

export default async function ExpensesPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const paymentStatusOptions = [
        ['with_payments', tr('withPayments')],
        ['overdue', tr('overdue')],
        ['DA_PAGARE', tr('unpaid')],
        ['COMPLETATO', tr('completed')],
        ['PAGATO_PARZIALMENTE', tr('partiallyPaid')]
    ];
    const invoiceStatusOptions = [
        ['NON_PREVISTA', tr('notRequired')],
        ['IN_ATTESA', tr('pending')],
        ['CONTESTAZIONE', tr('disputed')],
        ['PARZIALE', tr('partiallyInvoiced')],
        ['RICEVUTA', tr('issued')]
    ];
    const invoiceStatusFilterLabels = [
        ...invoiceStatusOptions,
        ['received', tr('invoicesReceived')],
        ['not_received', tr('invoicesNotReceived')]
    ];
    const expenseMobileSortOptions = [
        {value: 'receivedDate_desc', label: tr('newestOrderDate')},
        {value: 'receivedDate_asc', label: tr('oldestOrderDate')},
        {value: 'dueDate_desc', label: tr('latestDueDate')},
        {value: 'dueDate_asc', label: tr('earliestDueDate')},
        {value: 'paymentDate_desc', label: tr('latestPaymentDate')},
        {value: 'paymentDate_asc', label: tr('earliestPaymentDate')},
        {value: 'billingPeriod_desc', label: tr('latestBillingPeriod')},
        {value: 'billingPeriod_asc', label: tr('earliestBillingPeriod')},
        {value: 'supplier_asc', label: '↓ Fornitore (A-Z)'},
        {value: 'supplier_desc', label: '↑ Fornitore (Z-A)'},
        {value: 'merchant_asc', label: '↓ Esercente (A-Z)'},
        {value: 'merchant_desc', label: '↑ Esercente (Z-A)'},
        {value: 'description_asc', label: '↓ Descrizione (A-Z)'},
        {value: 'description_desc', label: '↑ Descrizione (Z-A)'},
        // { value: 'notes_asc', label: 'Note (A-Z)' },
        {value: 'category_asc', label: '↓ Categoria (A-Z)'},
        {value: 'category_desc', label: '↑ Categoria (Z-A)'},
        {value: 'bank_asc', label: '↓ Banca (A-Z)'},
        {value: 'channel_asc', label: tr('paymentChannelAZ')},
        {value: 'amount_desc', label: tr('highestAmount')},
        {value: 'amount_asc', label: tr('lowestAmount')},
        {value: 'paidAmount_desc', label: tr('highestPaid')},
        {value: 'paidAmount_asc', label: tr('lowestPaid')},
        {value: 'residual_desc', label: tr('highestBalance')},
        {value: 'residual_asc', label: tr('lowestBalance')},
        {value: 'paymentStatus_asc', label: tr('paymentStatusAZ')},
        {value: 'invoiceStatus_asc', label: tr('invoiceStatusAZ')},
        {value: 'declared_desc', label: tr('taxRelatedFirst')},
        {value: 'electronicInvoice_desc', label: tr('eInvoicesFirst')},
        {value: 'complete_desc', label: tr('completedFirst')},
        {value: 'automaticPayment_desc', label: tr('automaticPaymentFirst')},
        {value: 'vatRate_desc', label: '↓ IVA alta'},
        {value: 'recurring_desc', label: tr('recurringFirst')},
        {value: 'createdAt_desc', label: tr('recentlyCreated')},
        {value: 'updatedAt_desc', label: tr('recentlyUpdated')},
        // { value: 'id_desc', label: 'ID decrescente' },
        // { value: 'id_asc', label: 'ID crescente' }
    ];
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
    function monthNameFromIndex(monthIndex: number) {
        const label = new Intl.DateTimeFormat(locale, {month: 'long'}).format(new Date(2026, monthIndex, 1));
        return label.charAt(0).toUpperCase() + label.slice(1);
    }
    function quickOrderDateLabel(quickDateFilter: string, selectedYear: string) {
        const now = new Date();
        const parsedYear = Number(selectedYear);
        const year = Number.isFinite(parsedYear) && parsedYear > 0 ? parsedYear : now.getFullYear();
        const monthMatch = quickDateFilter.match(/^month_(\d{2})$/);
        const quarterMatch = quickDateFilter.match(/^quarter_([1-4])$/);

        if (quickDateFilter === 'last_30_days') return tr('lastDays', {days: 30});
        if (quickDateFilter === 'last_90_days') return tr('lastDays', {days: 90});

        if (monthMatch) {
            return `${monthNameFromIndex(Number(monthMatch[1]) - 1)} ${year}`;
        }

        if (quarterMatch) {
            const startMonth = (Number(quarterMatch[1]) - 1) * 3;
            return `${monthNameFromIndex(startMonth)} - ${monthNameFromIndex(startMonth + 2)} ${year}`;
        }

        if (quickDateFilter === 'year_to_date') {
            return `${monthNameFromIndex(0)} - ${monthNameFromIndex(11)} ${year}`;
        }

        return '';
    }
    function periodTotalsLabel({
                                   useFiscalPeriodFilter,
                                   billingPeriodFromFilter,
                                   billingPeriodToFilter,
                                   quickDateFilter,
                                   dateYearFilter,
                                   orderDateFromDefault,
                                   orderDateToDefault,
                               }: {
        useFiscalPeriodFilter: boolean;
        billingPeriodFromFilter: string;
        billingPeriodToFilter: string;
        quickDateFilter: string;
        dateYearFilter: string;
        orderDateFromDefault: string;
        orderDateToDefault: string;
    }) {
        if (useFiscalPeriodFilter) {
            if (billingPeriodFromFilter && billingPeriodToFilter && billingPeriodFromFilter !== billingPeriodToFilter) {
                return tr('taxPeriodFromTo', {v0: formatMonthInputLabel(billingPeriodFromFilter), v1: formatMonthInputLabel(billingPeriodToFilter)});
            }
            const value = billingPeriodFromFilter || billingPeriodToFilter;
            return value ? tr('taxPeriodTotals', {v0: formatMonthInputLabel(value)}) : tr('selectedTaxPeriodTotals');
        }

        const quickLabel = quickDateFilter ? quickOrderDateLabel(quickDateFilter, dateYearFilter) : '';
        if (quickLabel) return tr('summary', {v0: quickLabel});

        if (orderDateFromDefault && orderDateToDefault && orderDateFromDefault !== orderDateToDefault) {
            return tr('summaryFromTo', {v0: formatDateTextInputLabel(orderDateFromDefault), v1: formatDateTextInputLabel(orderDateToDefault)});
        }
        const value = orderDateFromDefault || orderDateToDefault;
        return value ? tr('summary', {v0: formatDateTextInputLabel(value)}) : tr('selectedDatesSummary');
    }
    function chartEuro(value: number | string | null | undefined) {
        const n = Number(value ?? 0);
        return new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: 'EUR',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0
        }).format(n);
    }
    const current = await requireWorkspace('/expenses');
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
    if (currentQuery.has('pending')) redirect(`/expenses?${normalizeDashboardTaskParams('expenses', currentQuery)}`);
    const currentQueryString = currentQuery.toString();
    const listHref = `/expenses${currentQueryString ? `?${currentQueryString}` : ''}`;
    const mobileListQuery = new URLSearchParams(currentQuery);
    mobileListQuery.set('mobileList', '1');
    const returnTo = encodeURIComponent(`/expenses?${mobileListQuery}`);
    const search = resolveExpenseSearch(filters, current.company.timeZone, new Date());
    const {
        dateYearFilter, useFiscalPeriodFilter, quickDateFilter, dateQuickSelectorValue,
        orderDateFromDefault, orderDateToDefault, quickBillingPeriodFilter, billingPeriodFromFilter,
        billingPeriodToFilter, orderDateFromFilter, orderDateToFilter, categoryFilter,
        expenseTypeFilter, amountFilterRaw, paymentStatusFilter, residualFilter,
        electronicInvoiceFilter, invoiceStatusFilter, invoiceStatusModeFilter, declaredFilter,
        attachmentsFilter, billingPeriodFromKey, billingPeriodToKey
    } = search;

    const [expenses, categories, banks, paymentMethods, suppliers, employees] = await Promise.all([
        prisma.expense.findMany({
            where: {workspaceId: current.workspace.id, companyId: current.company.id},
            include: {
                category: true,
                supplier: true,
                taxAuthority: {select: {name: true}},
                employee: true,
                payments: {include: {bank: true, paymentMethod: true}, orderBy: {id: 'asc'}},
                attachments: true
            },
            orderBy: [{year: 'desc'}, {month: 'desc'}, {receivedDate: 'desc'}]
        }),
        prisma.expenseCategory.findMany({where: {workspaceId: current.workspace.id}, orderBy: {id: 'asc'}}),
        prisma.bank.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.paymentMethod.findMany({where: {workspaceId: current.workspace.id}}),
        prisma.supplier.findMany({
            where: {workspaceId: current.workspace.id},
            orderBy: {businessName: 'asc'},
            take: 100
        }),
        prisma.employee.findMany({where: {workspaceId: current.workspace.id, companyId: current.company.id}, orderBy: [{lastName: 'asc'}, {firstName: 'asc'}]})
    ]);

    const orderedBanks = orderBanks(banks);
    const expensePaymentMethods = orderPaymentMethods(paymentMethods, 'EXPENSE');

    const orderedCategories = orderExpenseCategories(categories);

    const totalsFilterHref = (extraFilters: Record<string, string>) => {
        const query = new URLSearchParams(linkedListContextEntries(filters));
        if (quickDateFilter === 'all') query.set('dateQuick', 'all');
        if (useFiscalPeriodFilter) {
            if (billingPeriodFromFilter) query.set('billingPeriodFrom', billingPeriodFromFilter);
            if (billingPeriodToFilter) query.set('billingPeriodTo', billingPeriodToFilter);
        } else {
            if (orderDateFromDefault) query.set('orderDateFrom', orderDateFromDefault);
            if (orderDateToDefault) query.set('orderDateTo', orderDateToDefault);
        }
        if (expenseTypeFilter) query.set('expenseType', expenseTypeFilter);
        Object.entries(extraFilters).forEach(([key, value]) => {
            if (value) query.set(key, value);
        });
        query.set('mobileList', '1');
        const queryString = query.toString();
        return `/expenses${queryString ? `?${queryString}` : ''}`;
    };
    const nonDeclaredTotalsHref = totalsFilterHref({declared: 'undeclared'});
    const unpaidTotalsHref = totalsFilterHref({residual: 'open'});
    const invoicesNotReceivedHref = totalsFilterHref({declared: 'yes', invoiceStatus: 'not_received'});
    const overduePaymentsHref = totalsFilterHref({paymentStatus: 'overdue'});
    const reportMonth = reportMonthFromRange(
        billingPeriodFromFilter,
        billingPeriodToFilter,
        orderDateFromDefault,
        orderDateToDefault
    );
    const monthlyReportHref = reportMonth
        ? `/months/${reportMonth.year}/${reportMonth.month}?returnTo=${encodeURIComponent(listHref)}`
        : null;
    const flashMessages = {
        savedMessages: {
            created: tr('expenseCreated'),
            updated: tr('expenseUpdated'),
            deleted: tr('expenseRemoved'),
            bulk_updated: tr('expensesUpdated'),
            bulk_invoice_received: tr('selectedExpenseInvoicesMarkedAsReceived'),
            bulk_deleted: tr('expensesRemoved'),
            bulk_copied: tr('expensesCopied')
        },
        errorMessages: {
            export_empty: tr('noRecordsToExportForThisSearch'),
            export_failed: tr('exportFailedTryAgain'),
            invalid: tr('checkTheExpenseFields'),
            invalid_bulk_invoice: tr('selectOnlyStandardTaxRelatedExpensesThat'),
            invalid_bulk_payment_dates: tr('copyFailedToShiftPaymentDatesEach'),
            invalid_bulk_dates: tr('updateFailedCheckTheOrderAndDue'),
            invalid_bulk_supplier: tr('selectAValidMerchant'),
            invalid_bulk_supplier_records: tr('onlyStandardExpensesAllowBulkMerchantChanges'),
            invalid_bulk_accounting: tr('updateFailedCheckTheTaxAndAccounting'),
            invalid_bulk_accounting_records: tr('onlyStandardExpensesAllowBulkChangesTo'),
            invalid_attachment: tr('invalidAttachmentUsePdfJpgPngWebp'),
            supplier_not_found: tr('supplierNotFoundUseNewInThe'),
            not_found: tr('expenseNotFound'),
            in_use: tr('thisExpenseIsLinkedToOtherTransactions')
        }
    };

    const periodExpenses = expenses.filter(expense => {
        if (!matchesBillingPeriod(expense.month, expense.year, billingPeriodFromKey, billingPeriodToKey)) return false;
        if (!matchesIsoDate(expense.receivedDate, orderDateFromFilter, orderDateToFilter)) return false;
        return true;
    });

    const filteredExpenses = periodExpenses.filter(record => matchesExpenseSearch(record, search));

    const summarizeExpenses = (list: typeof expenses) => list.reduce((acc, expense) => {
        const amount = Number(expense.amount.toString());
        const vatRate = Number(expense.vatRate.toString());
        const paid = Math.min(amount, expense.payments.reduce((sum, payment) => sum + Number(payment.amount.toString()), 0));
        const residualAmount = Math.max(0, amount - paid);
        const overdueResidualAmount = isExpensePastDue(expense, new Date(), current.company.timeZone) ? residualAmount : 0;

        acc.total += amount;
        acc.paidVat += expense.expenseType === 'VAT_SETTLEMENT' ? paid : (expense.isDeclared ? vatAmountFromGross(paid, vatRate) : 0);
        acc.toPay += residualAmount;
        acc.overdue += overdueResidualAmount;
        if (isExpensePastDue(expense, new Date(), current.company.timeZone)) acc.overdueCount += 1;
        if (expenseAffectsFiscalAccounting(expense)) {
            acc.declared += amount;
            if (isExpenseInvoiceNotReceived(expense)) acc.invoicesNotReceived += 1;
        } else {
            acc.nonDeclared += amount;
        }
        return acc;
    }, {
        total: 0,
        paidVat: 0,
        declared: 0,
        nonDeclared: 0,
        toPay: 0,
        overdue: 0,
        overdueCount: 0,
        invoicesNotReceived: 0
    });

    const totals = summarizeExpenses(filteredExpenses);
    const totalsPeriodLabel = periodTotalsLabel({
        useFiscalPeriodFilter,
        billingPeriodFromFilter,
        billingPeriodToFilter,
        quickDateFilter,
        dateYearFilter,
        orderDateFromDefault,
        orderDateToDefault
    });

    const mobileSort = inputDefault(filters, 'mobileSort') || expenseMobileSortOptions[0].value;
    const mobileSortedExpenses = [...filteredExpenses].sort((a, b) => {
        const billingA = (a.year * 100) + a.month;
        const billingB = (b.year * 100) + b.month;
        const residualA = Math.max(0, Number(a.amount.toString()) - a.payments.reduce((sum, payment) => sum + Number(payment.amount.toString()), 0));
        const residualB = Math.max(0, Number(b.amount.toString()) - b.payments.reduce((sum, payment) => sum + Number(payment.amount.toString()), 0));

        switch (mobileSort) {
            case 'receivedDate_asc':
                return compareDate(a.receivedDate, b.receivedDate, 'asc');
            case 'dueDate_desc':
                return compareDate(a.dueDate, b.dueDate, 'desc');
            case 'dueDate_asc':
                return compareDate(a.dueDate, b.dueDate, 'asc');
            case 'paymentDate_desc':
                return compareDate(a.paymentDate, b.paymentDate, 'desc');
            case 'paymentDate_asc':
                return compareDate(a.paymentDate, b.paymentDate, 'asc');
            case 'billingPeriod_desc':
                return compareNumber(billingA, billingB, 'desc');
            case 'billingPeriod_asc':
                return compareNumber(billingA, billingB, 'asc');
            case 'supplier_asc':
                return compareText(expenseSupplierName(a), expenseSupplierName(b), 'asc');
            case 'supplier_desc':
                return compareText(expenseSupplierName(a), expenseSupplierName(b), 'desc');
            case 'merchant_asc':
                return compareText(expenseSupplierName(a), expenseSupplierName(b), 'asc');
            case 'merchant_desc':
                return compareText(expenseSupplierName(a), expenseSupplierName(b), 'desc');
            case 'description_asc':
                return compareText(a.description, b.description, 'asc');
            case 'description_desc':
                return compareText(a.description, b.description, 'desc');
            case 'notes_asc':
                return compareText(a.notes, b.notes, 'asc');
            case 'category_asc':
                return compareText(a.category?.name, b.category?.name, 'asc');
            case 'category_desc':
                return compareText(a.category?.name, b.category?.name, 'desc');
            case 'bank_asc':
                return compareText(a.payments[0]?.bank?.name, b.payments[0]?.bank?.name, 'asc');
            case 'channel_asc':
                return compareText(a.payments[0]?.paymentMethod.name, b.payments[0]?.paymentMethod.name, 'asc');
            case 'amount_desc':
                return compareNumber(a.amount, b.amount, 'desc');
            case 'amount_asc':
                return compareNumber(a.amount, b.amount, 'asc');
            case 'paidAmount_desc':
                return compareNumber(a.paidAmount, b.paidAmount, 'desc');
            case 'paidAmount_asc':
                return compareNumber(a.paidAmount, b.paidAmount, 'asc');
            case 'residual_desc':
                return compareNumber(residualA, residualB, 'desc');
            case 'residual_asc':
                return compareNumber(residualA, residualB, 'asc');
            case 'paymentStatus_asc':
                return compareText(a.paymentStatus, b.paymentStatus, 'asc');
            case 'invoiceStatus_asc':
                return compareText(a.invoiceStatus, b.invoiceStatus, 'asc');
            case 'declared_desc':
                return compareNumber(Number(expenseAffectsFiscalProfit(a)), Number(expenseAffectsFiscalProfit(b)), 'desc');
            case 'electronicInvoice_desc':
                return compareNumber(Number(a.hasElectronicInvoice), Number(b.hasElectronicInvoice), 'desc');
            case 'complete_desc':
                return compareNumber(Number(a.isComplete), Number(b.isComplete), 'desc');
            case 'automaticPayment_desc':
                return compareNumber(Number(a.isAutomaticPayment), Number(b.isAutomaticPayment), 'desc');
            case 'vatRate_desc':
                return compareNumber(a.vatRate, b.vatRate, 'desc');
            case 'recurring_desc':
                return compareNumber(Number(a.isRecurring), Number(b.isRecurring), 'desc');
            case 'createdAt_desc':
                return compareDate(a.createdAt, b.createdAt, 'desc');
            case 'updatedAt_desc':
                return compareDate(a.updatedAt, b.updatedAt, 'desc');
            case 'id_desc':
                return compareNumber(a.id, b.id, 'desc');
            case 'id_asc':
                return compareNumber(a.id, b.id, 'asc');
            default:
                return compareDate(a.receivedDate, b.receivedDate, 'desc');
        }
    });

    const expensesByCategory = Array.from(filteredExpenses.reduce((map, expense) => {
        const amount = Number(expense.amount.toString());
        const paid = expense.payments.reduce((sum, payment) => sum + Number(payment.amount.toString()), 0);
        const residual = Math.max(0, amount - paid);
        const name = expense.category?.name ?? tr('uncategorised');
        const code = expense.category?.code ?? tr('nA3');
        const key = `${code}-${name}`;
        const current = map.get(key) ?? {name, code, total: 0, residual: 0};
        current.total += amount;
        current.residual += residual;
        map.set(key, current);
        return map;
    }, new Map<string, ExpenseCategoryDatum>()).values()).sort((a, b) => b.total - a.total);

    const activeFilterItems = [
        search.accountingYearFilter && {label: tr('accountingYear'), value: search.accountingYearFilter},
        search.supplierIdFilter !== null && {label: tr('supplier'), value: suppliers.find(item => item.id === search.supplierIdFilter)?.businessName ?? `#${search.supplierIdFilter}`},
        search.employeeIdFilter !== null && {label: tr('employee'), value: (() => {const employee = employees.find(item => item.id === search.employeeIdFilter); return employee ? `${employee.firstName} ${employee.lastName}` : `#${search.employeeIdFilter}`;})()},
        orderDateFromDefault && {label: tr('orderDateFrom'), value: formatDateInputLabel(orderDateFromDefault)},
        orderDateToDefault && {label: tr('orderDateTo'), value: formatDateInputLabel(orderDateToDefault)},
        billingPeriodFromFilter && {label: tr('billingPeriodFrom'), value: billingPeriodFromFilter},
        billingPeriodToFilter && {label: tr('billingPeriodTo'), value: billingPeriodToFilter},
        categoryFilter && {label: tr('category'), value: categoryFilter},
        expenseTypeFilter && {
            label: tr('expenseType'),
            value: expenseTypeFilter === 'recurring' ? tr('recurring') : expenseTypeFilter === 'vat_settlement' ? tr('vatSettlement') : expenseTypeFilter === 'tax_contribution' ? tr('taxesAndContributions') : expenseTypeFilter === 'payroll' ? tr('salary') : expenseTypeFilter === 'counter' ? tr('counter') : tr('oneOff')
        },
        inputDefault(filters, 'merchant') && {label: tr('merchant'), value: inputDefault(filters, 'merchant')},
        inputDefault(filters, 'supplierQuick') && {label: tr('searchExpenses'), value: inputDefault(filters, 'supplierQuick')},
        inputDefault(filters, 'product') && {label: tr('description'), value: inputDefault(filters, 'product')},
        amountFilterRaw && {label: tr('amount'), value: amountFilterRaw},
        paymentStatusFilter && {
            label: tr('paymentStatus'),
            value: optionLabel(paymentStatusOptions, paymentStatusFilter)
        },
        residualFilter && {label: tr('remaining'), value: residualFilter === 'open' ? tr('withBalanceDue') : tr('settled')},
        electronicInvoiceFilter && {
            label: tr('electronicInvoice'),
            value: electronicInvoiceFilter === 'yes' ? tr('yes') : tr('no')
        },
        (invoiceStatusFilter || invoiceStatusModeFilter) && {
            label: tr('invoiceStatus'),
            value: optionLabel(invoiceStatusFilterLabels, invoiceStatusFilter || invoiceStatusModeFilter)
        },
        declaredFilter === 'undeclared' ? {label: tr('expenses'), value: tr('undeclared')} :
            declaredFilter && {label: tr('taxableProfit'), value: declaredFilter === 'yes' ? tr('included') : tr('excluded')},
        attachmentsFilter && {
            label: tr('attachments'),
            value: attachmentsFilter === 'with' ? tr('withAttachments') : tr('withoutAttachments')
        }
    ].filter(Boolean) as Array<{ label: string; value: string }>;

    return <div className="grid expense-page-content">
        {/*<Link className="btn btn-lg btn-default" href="/recurring-expenses"><span className="btn-icon">↻</span>Uscite ricorrenti</Link>*/}
        <NewExpensePanel
            categories={orderedCategories.map(c => ({
                id: c.id,
                code: c.code,
                name: c.name,
                icon: c.icon,
                isVatSettlementDefault: c.id === current.workspace.vatSettlementCategoryId
            }))}
            banks={orderedBanks.map(b => ({id: b.id, name: b.name, icon: b.icon, isFallback: b.isFallback, isPrimary: b.id === current.company.primaryBankId}))}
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
            employees={employees.map(employee => ({id: employee.id, firstName: employee.firstName, lastName: employee.lastName, employeeCode: employee.employeeCode, status: employee.status}))}
            initialOpen={inputDefault(filters, 'new') === '1'}
        />
        <ActionFeedbackBanner
            searchParams={rawFilters}
            savedMessages={flashMessages.savedMessages}
            errorMessages={flashMessages.errorMessages}
            defaultSavedMessage={tr('operationCompleted')}
            defaultErrorMessage={tr('unableToCompleteTheOperation')}
        />

        <MobileRecordViews title={tr('expenseList')} count={filteredExpenses.length} summary={<>

        <div className="card record-list-card expense-overview-card">
            <div className="mobile-page-title expense-mobile-page-title">
                <h2>{tr('expenses')}</h2><p className="muted">{tr('manageTaxRelatedAndNonTaxExpenses')}</p>

            </div>
            <div className="filter-drawer-wrapper period-filter-drawer-wrapper">
                <ExpenseFiltersDrawer
                    filters={filters}
                    employees={employees.map(({id, firstName, lastName, employeeCode}) => ({id, firstName, lastName, employeeCode}))}
                    categories={orderedCategories.map(category => ({
                        id: category.id,
                        code: category.code,
                        name: category.name,
                        icon: category.icon
                    }))}
                    quickDateFilter={quickDateFilter}
                    orderDateFromDefault={orderDateFromDefault}
                    orderDateToDefault={orderDateToDefault}
                    quickBillingPeriodFilter={quickBillingPeriodFilter}
                    billingPeriodFromFilter={billingPeriodFromFilter}
                    billingPeriodToFilter={billingPeriodToFilter}
                />
            </div>
            <ExpenseTrendSelectors
                years={quickPeriodYears(expenses, companyNow.getFullYear(), item => useFiscalPeriodFilter ? item.year : item.receivedDate?.getUTCFullYear())}
                dateQuick={dateQuickSelectorValue}
                dateYear={dateYearFilter || selectedYear}
                useFiscalPeriodFilter={useFiscalPeriodFilter}
                billingPeriodQuick={quickBillingPeriodFilter}
                billingPeriodYear={inputDefault(filters, 'billingPeriodYear') || selectedYear}
            />

            <section className="record-top-summary" aria-labelledby="record-top-summary-title">
                <div className="card-heading-row">
                    <div>
                        <div className="info-title-row"><h2 id="record-top-summary-title">{totalsPeriodLabel}</h2><InfoHint compactOnly title={tr('expenseSummary')}>{tr('summaryOfExpensesMatchingTheCurrentFilters')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('summaryOfExpensesMatchingTheCurrentFilters')}</p>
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
            <div className="record-top-summary-grid">
                    <div className="record-top-summary-item is-primary">
                        <span>{tr('totalExpensesIncludingVat')}</span>
                        <strong className={moneyTone(totals.total)}>{euro(totals.total, locale)}</strong>
                    </div>
                    <Link className="record-top-summary-item" href={nonDeclaredTotalsHref}>
                        <span>{tr('undeclaredExpenses')}</span>
                        <strong className={moneyTone(totals.nonDeclared)}>{euro(totals.nonDeclared, locale)}</strong>
                    </Link>
                    <Link className={`record-top-summary-item ${totals.toPay > 0 ? 'is-warning' : ''}`}
                          href={unpaidTotalsHref}>
                        <span>{tr('outstanding')}</span>
                        <strong className={moneyTone(totals.toPay)}>{euro(totals.toPay, locale)}</strong>
                    </Link>
                    <div className="record-top-summary-item">
                        <span>{tr('vatPaid')}</span>
                        <strong className={moneyTone(totals.paidVat)}>{euro(totals.paidVat, locale)}</strong>
                    </div>
                    <Link className={`record-top-summary-item ${totals.invoicesNotReceived > 0 ? 'is-invoice-waiting' : ''}`}
                          href={invoicesNotReceivedHref}>
                        <span>{tr('invoicesNotReceived')}</span>
                        <strong>{totals.invoicesNotReceived}</strong>
                    </Link>
                    <Link className={`record-top-summary-item ${totals.overdueCount > 0 ? 'is-critical' : ''}`}
                          href={overduePaymentsHref}>
                        <span>{tr('overduePayments')}</span>
                        <strong className={totals.overdueCount > 0 ? `badge color-badge tone-critical` : ``}>{totals.overdueCount}</strong>
                    </Link>
                </div>
            </section>

            {activeFilterItems.length ? <div className="recurring-active-filters">
                <div>
                    <div className="flex justify-start align-start">
                        <span className="flex-grow recurring-active-filters-title">{tr('activeFilters')}</span><RecordFiltersReset href={resetRecordListHref('/expenses', filters, false)}/>
                    </div>
                    <div className="flex justify-end align-start">
                        <div className="recurring-active-filter-tags">{activeFilterItems.map(item =>
                            <span className="badge" key={`${item.label}-${item.value}`}><strong>{item.label}:</strong> {item.value}</span>)}</div>
                    </div>
                </div>
            </div> : null}
            <ExpenseNewTriggerButton className="btn btn-lg btn-primary expense-mobile-summary-add">
                <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>{tr('addExpense')}
            </ExpenseNewTriggerButton>
            {/*<div className="record-summary-chart">*/}
            {/*    <ExpenseCategoryPieChart data={expensesByCategory}/>*/}
            {/*</div>*/}
        </div>
        </>}>
        <div className="card record-list-card record-list-grid --fixed">
            <div className="list-heading recurring-list-heading mobile-record-list-header">
                <div>
                    <h2>{tr('expenseList')}</h2>
                    <p className="muted record-list-results-summary">
                        <span>{tr('resultsShown')} {filteredExpenses.length}</span>
                    </p>
                </div>
                <MobileRecordCloseButton/>
            </div>

            <LiveSearch name="supplierQuick" label={tr('searchExpenses')} placeholder={tr('supplierMerchantEmployeeOrDescription')}/>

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

        document.addEventListener('submit', function(event) { const form = event.target; if (form && form.classList && form.classList.contains('confirm-delete-form')) { const message = form.getAttribute('data-confirm') || 'Confermi la rimozione?'; if (!confirm(message)) event.preventDefault(); } });
        (() => {
          const quick = document.getElementById('billingPeriodQuick');
          const from = document.getElementById('billingPeriodFrom');
          const to = document.getElementById('billingPeriodTo');
          if (!quick || !from || !to) return;
          const computeRange = (value) => {
                    if (value === 'all') return {from: '', to: ''};
            const now = new Date();
            const y = now.getFullYear();
            const m = now.getMonth();
            const fmt = (year, monthIndex) => {
              const date = new Date(year, monthIndex, 1);
              return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
            };
            const currentQuarter = Math.floor(m / 3);
            const monthMatch = String(value).match(/^month_(\d{2})$/);
            const quarterMatch = String(value).match(/^quarter_(\d)$/);
            if (value === 'last_30_days' || value === 'last_90_days') {
              const days = value === 'last_30_days' ? 30 : 90;
              const start = new Date(y, m, now.getDate() - (days - 1));
              return { from: fmt(start.getFullYear(), start.getMonth()), to: fmt(y, m) };
            }
            if (monthMatch) {
              const selectedMonth = Number(monthMatch[1]) - 1;
              return { from: fmt(y, selectedMonth), to: fmt(y, selectedMonth) };
            }
            if (quarterMatch) {
              const quarter = Number(quarterMatch[1]) - 1;
              return { from: fmt(y, quarter * 3), to: fmt(y, quarter * 3 + 2) };
            }
            if (value === 'previous_month') return { from: fmt(y, m - 1), to: fmt(y, m - 1) };
            if (value === 'current_quarter') return { from: fmt(y, currentQuarter * 3), to: fmt(y, currentQuarter * 3 + 2) };
            if (value === 'previous_quarter') return currentQuarter > 0 ? { from: fmt(y, (currentQuarter - 1) * 3), to: fmt(y, (currentQuarter - 1) * 3 + 2) } : { from: fmt(y - 1, 9), to: fmt(y - 1, 11) };
            if (value === 'year_to_date') return { from: fmt(y, 0), to: fmt(y, 11) };
            if (value === 'this_month') return { from: fmt(y, m), to: fmt(y, m) };
            return null;
          };
          quick.addEventListener('change', () => {
            const range = computeRange(quick.value);
            if (!range) return;
            from.value = range.from;
            to.value = range.to;
            ['orderDateFrom','orderDateTo','dateQuick'].forEach(id => { const field = document.getElementById(id); if (field) field.value = ''; });
          });
          [from, to].forEach((field) => field.addEventListener('change', () => { quick.value = ''; ['orderDateFrom','orderDateTo','dateQuick'].forEach(id => { const f = document.getElementById(id); if (f) f.value = ''; }); }));
        })();
        (() => {
          const quick = document.getElementById('dateQuick');
          const from = document.getElementById('orderDateFrom');
          const to = document.getElementById('orderDateTo');
          if (!quick || !from || !to) return;
          const computeRange = (value) => {
                    if (value === 'all') return {from: '', to: ''};
            const now = new Date();
            const y = now.getFullYear();
            const m = now.getMonth();
            const fmt = (date) => {
              const yy = date.getFullYear();
              const mm = String(date.getMonth() + 1).padStart(2, '0');
              const dd = String(date.getDate()).padStart(2, '0');
              return yy + '-' + mm + '-' + dd;
            };
            const fiscalQuarterRange = (yy, quarter) => ({ from: fmt(new Date(yy, quarter * 3, 1)), to: fmt(new Date(yy, quarter * 3 + 3, 0)) });
            const currentQuarter = Math.floor(m / 3);
            const monthMatch = String(value).match(/^month_(\d{2})$/);
            const quarterMatch = String(value).match(/^quarter_(\d)$/);
            if (value === 'last_30_days' || value === 'last_90_days') {
              const days = value === 'last_30_days' ? 30 : 90;
              return { from: fmt(new Date(y, m, now.getDate() - (days - 1))), to: fmt(now) };
            }
            if (monthMatch) {
              const selectedMonth = Number(monthMatch[1]) - 1;
              return { from: fmt(new Date(y, selectedMonth, 1)), to: fmt(new Date(y, selectedMonth + 1, 0)) };
            }
            if (quarterMatch) return fiscalQuarterRange(y, Number(quarterMatch[1]) - 1);
            if (value === 'previous_month') return { from: fmt(new Date(y, m - 1, 1)), to: fmt(new Date(y, m, 0)) };
            if (value === 'two_months_ago') return { from: fmt(new Date(y, m - 2, 1)), to: fmt(new Date(y, m - 1, 0)) };
            if (value === 'current_quarter') return fiscalQuarterRange(y, currentQuarter);
            if (value === 'last_quarter') return currentQuarter > 0 ? fiscalQuarterRange(y, currentQuarter - 1) : fiscalQuarterRange(y - 1, 3);
            if (value === 'previous_quarter') return currentQuarter > 0 ? fiscalQuarterRange(y, currentQuarter - 1) : fiscalQuarterRange(y - 1, 3);
            if (value === 'year_to_date') return { from: fmt(new Date(y, 0, 1)), to: fmt(new Date(y, 11, 31)) };
            if (value === 'this_month') return { from: fmt(new Date(y, m, 1)), to: fmt(new Date(y, m + 1, 0)) };
            return null;
          };
          quick.addEventListener('change', () => {
            const range = computeRange(quick.value);
            if (!range) return;
            from.value = range.from;
            to.value = range.to;
            ['billingPeriodFrom','billingPeriodTo','billingPeriodQuick'].forEach(id => { const field = document.getElementById(id); if (field) field.value = ''; });
          });
          [from, to].forEach((field) => field.addEventListener('change', () => { quick.value = ''; ['billingPeriodFrom','billingPeriodTo','billingPeriodQuick'].forEach(id => { const f = document.getElementById(id); if (f) f.value = ''; }); }));
        })();
      `
            }}/>

            <ExpensesList
                searchExport
                mobileSort={mobileSort}
                monthGrouping={!isSingleMonthRange(
                    useFiscalPeriodFilter ? billingPeriodFromFilter : orderDateFromDefault,
                    useFiscalPeriodFilter ? billingPeriodToFilter : orderDateToDefault
                )}
                timeZone={current.company.timeZone}
                expenses={filteredExpenses}
                mobileExpenses={mobileSortedExpenses}
                returnTo={returnTo}
                showSupplierColumn
                selectable
                formId="expenseBulkForm"
                filterAction={<ExpenseFiltersDrawer
                    filters={filters}
                    employees={employees.map(({id, firstName, lastName, employeeCode}) => ({id, firstName, lastName, employeeCode}))}
                    categories={orderedCategories.map(category => ({
                        id: category.id,
                        code: category.code,
                        name: category.name,
                        icon: category.icon
                    }))}
                    quickDateFilter={quickDateFilter}
                    orderDateFromDefault={orderDateFromDefault}
                    orderDateToDefault={orderDateToDefault}
                    quickBillingPeriodFilter={quickBillingPeriodFilter}
                    billingPeriodFromFilter={billingPeriodFromFilter}
                    billingPeriodToFilter={billingPeriodToFilter}
                    listAction
                />}
                categories={orderedCategories.map(c => ({
                    id: c.id,
                    code: c.code,
                    name: c.name,
                    icon: c.icon,
                    isVatSettlementDefault: c.id === current.workspace.vatSettlementCategoryId
                }))}
                banks={orderedBanks.map(b => ({id: b.id, name: b.name, icon: b.icon, isFallback: b.isFallback, isPrimary: b.id === current.company.primaryBankId}))}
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
                employees={employees.map(employee => ({id: employee.id, firstName: employee.firstName, lastName: employee.lastName, employeeCode: employee.employeeCode, status: employee.status}))}
                emptyMessage={tr('noExpensesMatchTheSelectedFilters')}
            />
        </div>
        </MobileRecordViews>
        {/*<div className="card record-list-card">*/}
        {/*  <ExpenseCategoryChart data={expensesByCategory} />*/}
        {/*</div>*/}
    </div>;
}
