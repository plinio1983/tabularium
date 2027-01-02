import {useLocale, useTranslations} from 'next-intl';
import SearchExportButton from '@/components/SearchExportButton';
import InfoHint from '@/components/InfoHint';
import {weekdayLabel} from '@/lib/recurring-cadence';
import {RecurringStateBadge, RecurringStateCard} from '@/components/RecurringStateProvider';
import RecurringStateToggle from '@/components/RecurringStateToggle';
import {filteredListHref} from '@/lib/live-search';
import LiveSearch from '@/components/LiveSearch';
import Link from 'next/link';
import BulkSelectionController from '@/components/BulkSelectionController';
import BulkChangeCategoryModal from '@/components/BulkChangeCategoryModal';
import RecurringExpenseBulkEditModal from '@/components/RecurringExpenseBulkEditModal';
import RecurringExpenseFiltersDrawer from '@/components/RecurringExpenseFiltersDrawer';
import RecurringExpenseDetailEditModalController from '@/components/RecurringExpenseDetailEditModalController';
import {euro} from '@/lib/money';
import {badgeClass, categoryLabel, categoryTone} from '@/lib/expense-ui';
import {compareDate, compareNumber, compareText} from '@/lib/mobile-sort';

const cadenceStyles: Record<string, { icon: string; className: string }> = {
    WEEKLY: {icon: '7G', className: 'tone-paid'},
    MONTHLY: {icon: '↻', className: 'tone-paid'},
    EVERY_2_MONTHS: {icon: '2M', className: 'tone-web'},
    EVERY_3_MONTHS: {icon: '3M', className: 'tone-installment'},
    EVERY_6_MONTHS: {icon: '6M', className: 'tone-services'},
    YEARLY: {icon: '12M', className: 'tone-taxes'},
    EVERY_2_YEARS: {icon: '24M', className: 'tone-neutral'}
};
const billingStyles: Record<string, { icon: string; className: string }> = {
    SAME_MONTH: {icon: 'M', className: 'tone-vat-22'},
    NEXT_MONTH: {icon: '+1', className: 'tone-vat-10'},
    CUSTOM_MONTH: {icon: 'CAL', className: 'tone-vat-4'}
};

function dateLabel(locale: string, value?: Date | string | null) {
    if (!value) return '-';
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? '-' : new Intl.DateTimeFormat(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    }).format(date);
}

function desktopStartDateLabel(locale: string, value?: Date | string | null) {
    if (!value) return '-';
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    const parts = new Intl.DateTimeFormat(locale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    }).formatToParts(date);
    const day = parts.find(part => part.type === 'day')?.value ?? '';
    const month = parts.find(part => part.type === 'month')?.value ?? '';
    const year = parts.find(part => part.type === 'year')?.value ?? '';
    return `${day} ${month.charAt(0).toUpperCase()}${month.slice(1)} ${year}`;
}

function inputDefault(filters: Record<string, string | string[] | undefined>, key: string) {
    const value = filters[key];
    return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function optionLabel(options: FilterOption[], value: string) {
    const id = Number(value);
    return options.find(option => option.id === id)?.name ?? value;
}

type FilterOption = { id: number; name: string; icon?: string | null; kind?: string; isFallback?: boolean | null };
type CategoryOption = { id: number; code?: string; name: string; icon?: string | null };
type SupplierOption = {
    id: number;
    businessName: string;
    alias?: string | null;
    email?: string | null;
    vatNumber?: string | null;
    iban?: string | null;
    pec?: string | null;
    taxCodeSdi?: string | null;
    internalNotes?: string | null;
    defaultExpenseCategoryId?: number | null;
    defaultVatRate?: string | number | null
};
type EmployeeOption = {
    id: number;
    firstName: string;
    lastName: string;
    employeeCode?: string | null;
    status: "ACTIVE" | "INACTIVE"
};

export default function RecurringExpensesList({
                                                  items,
                                                  filters,
                                                  categories,
                                                  banks,
                                                  paymentMethods,
                                                  suppliers,
                                                  employees = [],
                                              }: {
    items: any[];
    filters?: Record<string, string | string[] | undefined>;
    categories: CategoryOption[];
    banks: FilterOption[];
    paymentMethods: FilterOption[];
    suppliers: SupplierOption[];
    employees?: EmployeeOption[];
}) {
    const tr = useTranslations('records');
    const cadenceLabels: Record<string, string> = {
        WEEKLY: tr('weekly'), MONTHLY: tr('monthly'),
        EVERY_2_MONTHS: tr('every2Months'),
        EVERY_3_MONTHS: tr('every3Months'),
        EVERY_6_MONTHS: tr('every6Months'),
        YEARLY: tr('yearly'),
        EVERY_2_YEARS: tr('every2Years')
    };
    const billingLabels: Record<string, string> = {
        SAME_MONTH: tr('sameMonth'),
        NEXT_MONTH: tr('nextMonth'),
        CUSTOM_MONTH: tr('specifiedMonth')
    };
    const expenseTypeLabels: Record<string, string> = {
        STANDARD: tr('oneOff'),
        TAX_CONTRIBUTION: tr('taxesAndContributions'),
        PAYROLL: tr('salary')
    };
    const months = ['', tr('january'), tr('february'), tr('march'), tr('april'), tr('may'), tr('june'), tr('july'), tr('august'), tr('september'), tr('october'), tr('november'), tr('december')];
    const recurringMobileSortOptions = [
        {value: 'active_desc', label: tr('activeFirst')},
        {value: 'startDate_asc', label: tr('earliestStart')},
        {value: 'startDate_desc', label: tr('latestStart')},
        {value: 'supplier_asc', label: tr('supplierAZ')},
        {value: 'supplier_desc', label: tr('supplierZA')},
        {value: 'description_asc', label: tr('descriptionAZ')},
        {value: 'description_desc', label: tr('descriptionZA')},
        {value: 'notes_asc', label: tr('notesAZ')},
        {value: 'category_asc', label: tr('categoryAZ')},
        {value: 'category_desc', label: tr('categoryZA')},
        {value: 'amount_desc', label: tr('highestAmount2')},
        {value: 'amount_asc', label: tr('lowestAmount2')},
        {value: 'cadence_asc', label: tr('frequencyAZ')},
        {value: 'dueDay_asc', label: tr('dueDayAscending')},
        {value: 'dueMonth_asc', label: tr('dueMonthAscending')},
        {value: 'billingPeriodMode_asc', label: tr('billingPeriodAZ')},
        {value: 'billingMonth_asc', label: tr('billingMonthAscending')},
        {value: 'automaticPayment_desc', label: tr('automaticPaymentFirst2')},
        {value: 'paymentMethod_asc', label: tr('paymentMethodAZ')},
        {value: 'bank_asc', label: tr('bankAZ')},
        {value: 'declared_desc', label: tr('taxRelatedFirst2')},
        {value: 'electronicInvoice_desc', label: tr('eInvoicesFirst2')},
        {value: 'vatRate_desc', label: tr('highestVat')},
        {value: 'createdAt_desc', label: tr('recentlyCreated2')},
        {value: 'updatedAt_desc', label: tr('recentlyUpdated2')},
        // { value: 'id_desc', label: 'ID decrescente' },
        // { value: 'id_asc', label: 'ID crescente' }
    ];
    function dueLabel(item: any) {
        if (item.cadence === 'WEEKLY') return weekdayLabel(item.dueDay, locale);
        if (item.dueMonth) return `${item.dueDay ?? '-'} ${months[item.dueMonth] ?? ''}`;
        if (item.dueDay) return tr('day', {v0: item.dueDay});
        return '-';
    }
    const activeLabels: Record<string, string> = {
        true: tr('active'),
        false: tr('disabled2')
    };
    const locale = useLocale();
    const itemCount = items.length;
    const currentFilters = filters ?? {};
    const listHref = filteredListHref('/recurring-expenses', currentFilters);
    const returnTo = encodeURIComponent(listHref);
    const mobileSort = inputDefault(currentFilters, 'mobileSort') || recurringMobileSortOptions[0].value;
    const mobileSortedItems = [...items].sort((a, b) => {
        const supplierA = a.supplier?.businessName || a.merchant;
        const supplierB = b.supplier?.businessName || b.merchant;
        const paymentA = a.paymentMethod?.name;
        const paymentB = b.paymentMethod?.name;

        switch (mobileSort) {
            case 'startDate_asc':
                return compareDate(a.startDate, b.startDate, 'asc');
            case 'startDate_desc':
                return compareDate(a.startDate, b.startDate, 'desc');
            case 'supplier_asc':
                return compareText(supplierA, supplierB, 'asc');
            case 'supplier_desc':
                return compareText(supplierA, supplierB, 'desc');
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
            case 'amount_desc':
                return compareNumber(a.amount, b.amount, 'desc');
            case 'amount_asc':
                return compareNumber(a.amount, b.amount, 'asc');
            case 'cadence_asc':
                return compareText(a.cadence, b.cadence, 'asc');
            case 'dueDay_asc':
                return compareNumber(a.dueDay, b.dueDay, 'asc');
            case 'dueMonth_asc':
                return compareNumber(a.dueMonth, b.dueMonth, 'asc');
            case 'billingPeriodMode_asc':
                return compareText(a.billingPeriodMode, b.billingPeriodMode, 'asc');
            case 'billingMonth_asc':
                return compareNumber(a.billingMonth, b.billingMonth, 'asc');
            case 'automaticPayment_desc':
                return compareNumber(Number(a.isAutomaticPayment), Number(b.isAutomaticPayment), 'desc');
            case 'paymentMethod_asc':
                return compareText(paymentA, paymentB, 'asc');
            case 'bank_asc':
                return compareText(a.bank?.name, b.bank?.name, 'asc');
            case 'declared_desc':
                return compareNumber(Number(a.isDeclared), Number(b.isDeclared), 'desc');
            case 'electronicInvoice_desc':
                return compareNumber(Number(a.hasElectronicInvoice), Number(b.hasElectronicInvoice), 'desc');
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
                return compareNumber(Number(a.isActive), Number(b.isActive), 'desc') || compareDate(a.startDate, b.startDate, 'asc');
        }
    });
    const activeFilterItems = [
        inputDefault(currentFilters, 'search') ? tr('search', {v0: inputDefault(currentFilters, 'search')}) : '',
        inputDefault(currentFilters, 'merchant') ? tr('supplier2', {v0: inputDefault(currentFilters, 'merchant')}) : '',
        inputDefault(currentFilters, 'description') ? tr('description2', {v0: inputDefault(currentFilters, 'description')}) : '',
        inputDefault(currentFilters, 'categoryId') ? tr('category2', {v0: optionLabel(categories, inputDefault(currentFilters, 'categoryId'))}) : '',
        inputDefault(currentFilters, 'isActive') ? tr('status2', {v0: activeLabels[inputDefault(currentFilters, 'isActive')] ?? inputDefault(currentFilters, 'isActive')}) : '',
        inputDefault(currentFilters, 'cadence') ? tr('frequency2', {v0: cadenceLabels[inputDefault(currentFilters, 'cadence')] ?? inputDefault(currentFilters, 'cadence')}) : '',
        inputDefault(currentFilters, 'billingPeriodMode') ? tr('period2', {v0: billingLabels[inputDefault(currentFilters, 'billingPeriodMode')] ?? inputDefault(currentFilters, 'billingPeriodMode')}) : '',
        inputDefault(currentFilters, 'paymentMethodId') ? tr('payment2', {v0: optionLabel(paymentMethods, inputDefault(currentFilters, 'paymentMethodId'))}) : '',
        inputDefault(currentFilters, 'bankId') ? tr('bank2', {v0: optionLabel(banks, inputDefault(currentFilters, 'bankId'))}) : '',
        inputDefault(currentFilters, 'amountMin') ? tr('minimumAmount2', {v0: inputDefault(currentFilters, 'amountMin')}) : '',
        inputDefault(currentFilters, 'amountMax') ? tr('maximumAmount2', {v0: inputDefault(currentFilters, 'amountMax')}) : '',
    ].filter(Boolean);
    return <div className="card recurring-expenses-card">
        <RecurringExpenseDetailEditModalController categories={categories} banks={banks} paymentMethods={paymentMethods} suppliers={suppliers} employees={employees} returnTo={listHref}/>
        <div className="list-heading recurring-list-heading mobile-page-title recurring-expense-mobile-page-title">
            <div>
                <div className="info-title-row"><h2>{tr('recurringExpenses')}</h2><InfoHint compactOnly title={tr('recurringExpenses')}>{tr('manageRecurringExpenseRules')}</InfoHint></div><p className="muted info-hint-desktop-text">{tr('manageRecurringExpenseRules')}</p>
            </div>
            <button className="btn btn-lg btn-primary recurring-expense-title-add" type="button"
                    data-recurring-expense-new aria-label={tr('newRecurringExpense')}>
                <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>
            </button>
        </div>
        <LiveSearch name="search" label={tr('searchRecurringExpenses')} placeholder={tr('supplierMerchantEmployeeOrDescription')}/>
        {activeFilterItems.length ? <div className="recurring-active-filters">
            <div>
                <span className="recurring-active-filters-title">{tr('activeFilters')}</span>
                <div className="recurring-active-filter-tags">
                    {activeFilterItems.map(item => <span className="badge" key={item}>{item}</span>)}
                </div>
            </div>
            <Link className="btn btn-lg btn-default recurring-active-filters-reset" href="/recurring-expenses"><span className="btn-icon">↺</span> {tr('reset')}</Link>
        </div> : null}

        <BulkSelectionController/>
        <RecurringExpenseBulkEditModal formId="recurringExpenseBulkForm" action={`/api/recurring-expenses/bulk?returnTo=${returnTo}`} categories={categories} methods={paymentMethods} banks={banks}/>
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
    `
        }}/>
        <p className="muted">{tr('resultsShown')} {itemCount}</p>
        <form id="recurringExpenseBulkForm" action={`/api/recurring-expenses/bulk?returnTo=${returnTo}`} method="post" className="bulk-actions-bar grouped-bulk-actions-bar recurring-bulk-actions-bar confirm-bulk-form" data-bulk-button-group="true">
            <label className="bulk-select-all-inline">
                <input type="checkbox" className="bulk-select-all" data-bulk-target="recurringExpenseBulkForm" aria-label={tr('selectAllVisibleRecurringExpenses')}/>
            </label>
            <div className="bulk-action-buttons btn-group">
                <details className="bulk-action-menu bulk-action-menu-disabled" data-bulk-menu data-bulk-form="recurringExpenseBulkForm">
                    <summary className="bulk-action-trigger" aria-label={tr('bulkActions')}>
                        <span className="btn-icon" aria-hidden="true">⚙</span><span className="bulk-label">{tr('actions')}</span>
                    </summary>
                    <div className="bulk-action-menu-panel">
                        <button className="btn btn-lg btn-option danger-menu-item" type="submit" name="bulkAction" value="delete" data-confirm-label={tr('delete')}><span className="btn-icon">🗑</span><span>{tr('deleteSelected')}</span></button>
                        <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="activate" data-confirm-label={tr('enableSelected')}>{tr('onEnableSelected')}</button>
                        <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="deactivate" data-confirm-label={tr('disableSelected')}>{tr('offDisableSelected')}</button>
                        <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="export_csv"
                                formAction="/api/exports/recurring-expenses" formMethod="post" data-confirm-label={tr('exportData')}>
                            <span className="btn-icon">⇩</span><span className="hidden-sm-down">{tr('exportData')}</span>
                        </button>
                        <BulkChangeCategoryModal
                            formId="recurringExpenseBulkForm"
                            action={`/api/recurring-expenses/bulk?returnTo=${returnTo}`}
                            fieldName="categoryId"
                            categories={categories.map(category => ({
                                value: String(category.id),
                                label: category.name,
                                icon: category.icon
                            }))}
                        />
                    </div>
                </details>
                <div className="bulk-direct-actions" data-bulk-direct-actions data-bulk-form="recurringExpenseBulkForm" data-bulk-multi-edit="true" data-bulk-edit-event="true" data-edit-base="/recurring-expenses/" data-edit-suffix="" data-edit-trigger-attr="data-recurring-expense-detail-edit-id" data-return-to={returnTo}>
                    <a href="#" className="bulk-direct-link is-disabled" data-bulk-edit aria-disabled="true"><span className="btn-icon">✎</span><span className="hidden-sm-down">{tr('edit')}</span></a>
                    <button type="submit" className="bulk-direct-link is-disabled" name="bulkAction" value="deactivate" data-bulk-shortcut data-recurring-state-action data-floating-label={tr('disable')} data-floating-icon="⏻" data-confirm-label={tr('disable')} disabled><span className="btn-icon">⏻</span><span className="bulk-label" data-recurring-state-label>{tr('disable')}</span></button>
                    <SearchExportButton entity="recurring-expenses" returnTo={returnTo} disabled={!items.length}/>
                </div>
            </div>
            <div className="bulk-inner-container">
                <button className="bulk-direct-link bulk-add-link btn btn-lg btn-primary recurring-expense-bar-add" type="button" data-bulk-new data-recurring-expense-new data-floating-label={tr('recurringExpense2')}>
                    <span className="btn-icon btn-icon-add">＋</span>
                    <span className="hidden-sm-down">{tr('recurringExpense2')}</span>
                </button>
                <RecurringExpenseFiltersDrawer filters={filters ?? {}} categories={categories} banks={banks} paymentMethods={paymentMethods}/>
            </div>
        </form>
        {items.length ? <>
            <div className="table-scroll recurring-expenses-desktop-table-scroll">
                <table className="expenses-table compact-recurring-expenses-table">
                    <thead>
                    <tr>
                        <th className="cell-center">
                            <input type="checkbox" className="bulk-select-all" data-bulk-target="recurringExpenseBulkForm" aria-label={tr('selectAllRecurringExpenses')}/>
                        </th>
                        <th className="cell-left">{tr('status')}</th>
                        <th className="cell-left">{tr('reference')}</th>
                        <th className="cell-left">{tr('description')}</th>
                        <th className="cell-left">{tr('category')}</th>
                        <th className="cell-right">{tr('amount')}</th>
                        <th className="cell-left">{tr('frequency')}</th>
                        <th className="cell-left">{tr('dueDate')}</th>
                        <th className="cell-left"><span className="th-wrap">{tr('period')}<br/>{tr('bill')}</span></th>
                        <th className="cell-left">{tr('payment')}</th>
                        <th className="cell-left">{tr('start')}</th>
                    </tr>
                    </thead>
                    <tbody>
                    {items.map(item => {
                        const supplier = item.supplier?.businessName || item.merchant || '-';
                        const billing = `${billingLabels[item.billingPeriodMode] ?? item.billingPeriodMode}${item.billingMonth ? ` · ${months[item.billingMonth]}` : ''}`;
                        const paymentChannelName = item.paymentMethod?.name;
                        const payment = paymentChannelName ? `${item.paymentMethod?.icon ?? '  •  '} ${paymentChannelName}${item.bank ? ` · ${item.bank.icon ?? '  •  '} ${item.bank.name}` : ''}` : '-';
                        const categoryClassName = categoryTone(item.category);
                        const cadenceStyle = cadenceStyles[item.cadence] ?? {icon: '↻', className: 'tone-neutral'};
                        const billingStyle = billingStyles[item.billingPeriodMode] ?? {
                            icon: 'CAL',
                            className: 'tone-neutral'
                        };

                        return <tr className="clickable-desktop-row" data-row-href={`/recurring-expenses/${item.id}?returnTo=${returnTo}`} tabIndex={0} key={item.id}>
                            <td className="cell-center">
                                <input form="recurringExpenseBulkForm" type="checkbox" name="ids" value={item.id} data-recurring-active={String(item.isActive)} aria-label={tr('selectRecurringExpense', {v0: item.id})}/>
                            </td>
                            <td className="cell-left">
                                <RecurringStateToggle variant="button" kind="expense" id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} returnTo={returnTo}/>
                            </td>
                            <td className="cell-left recurring-supplier-cell" title={supplier}>
                                <span className={badgeClass('tone-neutral')}>{expenseTypeLabels[item.expenseType] ?? tr('oneOff')}</span> {supplier}
                            </td>
                            <td className="cell-left recurring-description-cell" title={item.description ?? ''}>{item.description || '-'}</td>
                            <td className="cell-left">{item.category ?
                                <span title={item.category.name} className={badgeClass(categoryClassName)}>{categoryLabel(item.category, item.category.code)}</span> :
                                <span className={badgeClass('tone-neutral')}>  {tr('nA2')}</span>}</td>
                            <td className="cell-right nowrap-cell">
                                <strong className="recurring-table-amount">{euro(item.amount.toString(), locale)}</strong>
                            </td>
                            <td className="cell-left">
                                <span className={badgeClass(cadenceStyle.className)}>{cadenceStyle.icon} {cadenceLabels[item.cadence] ?? item.cadence}</span>
                            </td>
                            <td className="cell-left nowrap-cell">
                                <span className={badgeClass('tone-waiting')}>📅 {dueLabel(item)}</span></td>
                            <td className="cell-left nowrap-cell">
                                <span className={badgeClass(billingStyle.className)}>{billingStyle.icon} {billing}</span>
                            </td>
                            <td className="cell-left recurring-payment-cell" title={payment}>{paymentChannelName ?
                                <span className={badgeClass(item.bank ? 'tone-bank-services' : 'tone-neutral')}>{payment}</span> :
                                <span className={badgeClass('tone-neutral')}>  {tr('manual3')}</span>}</td>
                            <td className="cell-left nowrap-cell">{desktopStartDateLabel(locale, item.startDate)}</td>
                        </tr>;
                    })}
                    </tbody>
                </table>
            </div>

            <div className="recurring-expenses-mobile-list" aria-label={tr('recurringExpenseList')}>
                {mobileSortedItems.map(item => {
                    const cadence = cadenceLabels[item.cadence] ?? item.cadence;
                    const billing = `${billingLabels[item.billingPeriodMode] ?? item.billingPeriodMode}${item.billingMonth ? ` · ${months[item.billingMonth]}` : ''}`;
                    const supplier = item.supplier?.businessName || item.merchant || tr('supplierNotSet');
                    const paymentChannelName = item.paymentMethod?.name;
                    // const payment = paymentChannelName ? `${item.paymentMethod?.icon ?? '  •  '} ${paymentChannelName}${item.bank ? ` · ${item.bank.icon ?? '  •  '} ${item.bank.name}` : ''}` : 'Pagamento manuale';
                    const payment = paymentChannelName ? `${item.paymentMethod?.icon ?? '  •  '} ${paymentChannelName}` : tr('manual');
                    return <div className="recurring-mobile-item-shell" key={`mobile-recurring-${item.id}`}>
                        <div className="recurring-mobile-select">
                            <input form="recurringExpenseBulkForm" type="checkbox" name="ids" value={item.id} data-recurring-active={String(item.isActive)} aria-label={tr('selectRecurringExpense', {v0: item.id})}/>
                        </div>
                        <Link className="recurring-mobile-item-link" href={`/recurring-expenses/${item.id}?returnTo=${returnTo}`}>
                            <RecurringStateCard kind="expense" id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)}>
                                <div className="recurring-mobile-top">
                                    <div className="recurring-mobile-main-title">
                                        <span className="badge tone-insurance">{cadence}</span>
                                        <span className="badge">{expenseTypeLabels[item.expenseType] ?? tr('oneOff')}</span>
                                        <span className="badge">{dueLabel(item)}</span>
                                    </div>
                                    <strong className="recurring-mobile-amount">{euro(item.amount.toString(), locale)}</strong>
                                </div>
                                <div className="recurring-mobile-top-middle">
                                    <RecurringStateBadge kind="expense" id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)}/>
                                    <strong>{supplier}</strong>
                                    <div className="recurring-mobile-right"><strong>{payment}</strong></div>
                                </div>

                                <div className="recurring-mobile-middle">
                                    <div className="recurring-mobile-description">{item.description || tr('recurringExpenseWithoutDescription')}</div>
                                    <div><span className="badge">{item.category?.name ?? tr('uncategorised')}</span></div>
                                </div>

                                {/*<div className="recurring-mobile-badges">*/}
                                {/*<span>{cadence}</span>*/}
                                {/*<span>Scad. {dueLabel(item)}</span>*/}
                                {/*</div>*/}

                                <div className="recurring-mobile-meta">
                                    <div><span>{tr('billingPeriod')}</span><strong>{billing}</strong></div>
                                    <div className="recurring-mobile-meta-right">
                                        <span>{item.endDate ? tr('period') : tr('start')}</span><strong>{dateLabel(locale, item.startDate)}{item.endDate ? ` – ${dateLabel(locale, item.endDate)}` : ''}</strong>
                                    </div>
                                </div>
                            </RecurringStateCard>
                        </Link>
                    </div>;
                })}
            </div>
        </> : <p className="muted">{tr('noRecurringExpensesConfigured')}</p>}
    </div>;
}
