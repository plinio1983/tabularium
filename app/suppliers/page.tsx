import {getTranslations, getLocale} from 'next-intl/server';
import {useTranslations} from 'next-intl';
import {matchesPartySearch} from '@/lib/entity-list-search';
import SearchExportButton from '@/components/SearchExportButton';
import InfoHint from '@/components/InfoHint';
import Link from 'next/link';
import BulkSelectionController from '@/components/BulkSelectionController';
import {prisma} from '@/lib/prisma';
import {euro} from '@/lib/money';
import NewSupplierPanel from '@/components/NewSupplierPanel';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import SupplierFiltersDrawer from '@/components/SupplierFiltersDrawer';
import SortableTableController from '@/components/SortableTableController';
import SupplierEditModalController from '@/components/SupplierEditModalController';
import {requireWorkspace} from '@/lib/auth';
import {stripFlashRecord, stripFlashSearchParams} from '@/lib/flash';
import {compareDate, compareNumber, compareText} from '@/lib/mobile-sort';
import LiveSearch from '@/components/LiveSearch';
import {yearMonthInTimeZone} from '@/lib/company-time';

function inputDefault(searchParams: Record<string, string | string[] | undefined>, key: string) {
    const value = searchParams[key];
    return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function ActiveFilterSummary({items}: { items: Array<{ label: string; value: string }> }) {
    const tr = useTranslations('records');
    return <div className="active-filter-summary">
        <span className="active-filter-summary-title">{tr('activeFilters2')}</span>
        {items.length ? items.map(item =>
                <span className="active-filter-chip"
                      key={`${item.label}-${item.value}`}><strong>{item.label}:</strong> {item.value}</span>) :
            <span className="active-filter-empty">{tr('noFiltersApplied')}</span>}
        <Link className="btn btn-lg btn-default reset-btn" href="/suppliers"><span
            className="btn-icon">↺</span> {tr('reset')}</Link>
    </div>;
}

export default async function SuppliersPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const supplierMobileSortOptions = [
        {value: 'businessName_asc', label: tr('businessNameAZ')},
        {value: 'businessName_desc', label: tr('businessNameZA')},
        {value: 'alias_asc', label: tr('contactPersonAZ')},
        {value: 'alias_desc', label: tr('contactPersonZA')},
        {value: 'email_asc', label: tr('emailAZ')},
        {value: 'vatNumber_asc', label: tr('vatTaxIdAZ')},
        {value: 'iban_asc', label: tr('ibanAZ')},
        {value: 'pec_asc', label: tr('pecAZ')},
        {value: 'taxCodeSdi_asc', label: tr('sdiCodeAZ')},
        {value: 'internalNotes_asc', label: tr('internalNotesAZ')},
        {value: 'openExpensesCount_desc', label: tr('mostOutstandingOrders')},
        {value: 'openExpensesCount_asc', label: tr('fewestOutstandingOrders')},
        {value: 'amountToPay_desc', label: tr('highestAmountDue')},
        {value: 'amountToPay_asc', label: tr('lowestAmountDue')},
        {value: 'annualOrdersCount_desc', label: tr('mostOrdersThisYear')},
        {value: 'annualOrdersCount_asc', label: tr('fewestOrdersThisYear')},
        {value: 'annualPurchasedAmount_desc', label: tr('highestAnnualPurchases')},
        {value: 'annualPurchasedAmount_asc', label: tr('lowestAnnualPurchases')},
        {value: 'createdAt_desc', label: tr('recentlyCreated2')},
        {value: 'updatedAt_desc', label: tr('recentlyUpdated2')},
        // { value: 'id_desc', label: 'ID decrescente' },
        // { value: 'id_asc', label: 'ID crescente' }
    ];
    const current = await requireWorkspace('/suppliers');
    const rawFilters = (await searchParams) ?? {};
    const filters = stripFlashRecord(rawFilters);
    const currentYear = yearMonthInTimeZone(current.company.timeZone).year;
    const currentQuery = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
        if (Array.isArray(value)) value.forEach(item => item && currentQuery.append(key, item));
        else if (value) currentQuery.set(key, value);
    });
    stripFlashSearchParams(currentQuery);
    const currentQueryString = currentQuery.toString();
    const supplierListHref = `/suppliers${currentQueryString ? `?${currentQueryString}` : ''}`;
    const returnTo = encodeURIComponent(supplierListHref);

    const [suppliers, categories] = await Promise.all([
        prisma.supplier.findMany({
            where: {
                workspaceId: current.workspace.id,
                ...(inputDefault(filters, 'businessName').trim() ? {
                    businessName: {
                        contains: inputDefault(filters, 'businessName').trim(),
                        mode: 'insensitive' as const
                    }
                } : {})
            },
            orderBy: {businessName: 'asc'},
            include: {expenses: {where: {companyId: current.company.id}, include: {payments: true}}}
        }),
        prisma.expenseCategory.findMany({
            where: {workspaceId: current.workspace.id},
            orderBy: {name: 'asc'}
        })
    ]);
    const categoryOptions = categories.map(category => ({id: category.id, name: category.name, icon: category.icon}));

    const supplierRows = suppliers.map(supplier => {
        const openExpenses = supplier.expenses.map(expense => {
            const amount = Number(expense.amount.toString());
            const paid = expense.payments.reduce((sum, payment) => sum + Number(payment.amount.toString()), 0);
            return Math.max(0, amount - paid);
        }).filter(residual => residual > 0);
        const annualExpenses = supplier.expenses.filter(expense => expense.year === currentYear);
        const annualOrdersCount = annualExpenses.length;
        const annualPurchasedAmount = annualExpenses.reduce((sum, expense) => sum + Number(expense.amount.toString()), 0);
        const amountToPay = openExpenses.reduce((sum, residual) => sum + residual, 0);
        return {
            supplier,
            openExpensesCount: openExpenses.length,
            amountToPay,
            annualOrdersCount,
            annualPurchasedAmount
        };
    });

    const filteredSupplierRows = supplierRows.filter(({supplier}) => matchesPartySearch(supplier, filters, 'suppliers'));
    const mobileSort = inputDefault(filters, 'mobileSort') || supplierMobileSortOptions[0].value;
    const mobileSortedSupplierRows = [...filteredSupplierRows].sort((a, b) => {
        switch (mobileSort) {
            case 'businessName_desc':
                return compareText(a.supplier.businessName, b.supplier.businessName, 'desc');
            case 'alias_asc':
                return compareText(a.supplier.alias, b.supplier.alias, 'asc');
            case 'alias_desc':
                return compareText(a.supplier.alias, b.supplier.alias, 'desc');
            case 'email_asc':
                return compareText(a.supplier.email, b.supplier.email, 'asc');
            case 'vatNumber_asc':
                return compareText(a.supplier.vatNumber, b.supplier.vatNumber, 'asc');
            case 'iban_asc':
                return compareText(a.supplier.iban, b.supplier.iban, 'asc');
            case 'pec_asc':
                return compareText(a.supplier.pec, b.supplier.pec, 'asc');
            case 'taxCodeSdi_asc':
                return compareText(a.supplier.taxCodeSdi, b.supplier.taxCodeSdi, 'asc');
            case 'internalNotes_asc':
                return compareText(a.supplier.internalNotes, b.supplier.internalNotes, 'asc');
            case 'openExpensesCount_desc':
                return compareNumber(a.openExpensesCount, b.openExpensesCount, 'desc');
            case 'openExpensesCount_asc':
                return compareNumber(a.openExpensesCount, b.openExpensesCount, 'asc');
            case 'amountToPay_desc':
                return compareNumber(a.amountToPay, b.amountToPay, 'desc');
            case 'amountToPay_asc':
                return compareNumber(a.amountToPay, b.amountToPay, 'asc');
            case 'annualOrdersCount_desc':
                return compareNumber(a.annualOrdersCount, b.annualOrdersCount, 'desc');
            case 'annualOrdersCount_asc':
                return compareNumber(a.annualOrdersCount, b.annualOrdersCount, 'asc');
            case 'annualPurchasedAmount_desc':
                return compareNumber(a.annualPurchasedAmount, b.annualPurchasedAmount, 'desc');
            case 'annualPurchasedAmount_asc':
                return compareNumber(a.annualPurchasedAmount, b.annualPurchasedAmount, 'asc');
            case 'createdAt_desc':
                return compareDate(a.supplier.createdAt, b.supplier.createdAt, 'desc');
            case 'updatedAt_desc':
                return compareDate(a.supplier.updatedAt, b.supplier.updatedAt, 'desc');
            case 'id_desc':
                return compareNumber(a.supplier.id, b.supplier.id, 'desc');
            case 'id_asc':
                return compareNumber(a.supplier.id, b.supplier.id, 'asc');
            default:
                return compareText(a.supplier.businessName, b.supplier.businessName, 'asc');
        }
    });

    const activeFilterItems = [
        inputDefault(filters, 'businessName') && {
            label: tr('businessName'),
            value: inputDefault(filters, 'businessName')
        },
        inputDefault(filters, 'alias') && {label: tr('contact2'), value: inputDefault(filters, 'alias')},
        inputDefault(filters, 'email') && {label: tr('email'), value: inputDefault(filters, 'email')},
        inputDefault(filters, 'vatNumber') && {label: tr('vatNoTaxCode'), value: inputDefault(filters, 'vatNumber')},
        inputDefault(filters, 'iban') && {label: 'IBAN', value: inputDefault(filters, 'iban')},
        inputDefault(filters, 'pec') && {label: 'PEC', value: inputDefault(filters, 'pec')},
        inputDefault(filters, 'taxCodeSdi') && {label: tr('sdiCode'), value: inputDefault(filters, 'taxCodeSdi')}
    ].filter(Boolean) as Array<{ label: string; value: string }>;
    const flashMessages = {
        savedMessages: {
            created: tr('supplierCreated'),
            updated: tr('supplierUpdated'),
            deleted: tr('supplierRemoved'),
            bulk_updated: tr('suppliersUpdated'),
            bulk_deleted: tr('suppliersRemoved')
        },
        errorMessages: {
            invalid: tr('checkTheSupplierDetails'),
            not_found: tr('supplierNotFound'),
            in_use: tr('cannotDeleteTheSelectedSuppliersBecauseThey'),
            in_use_recurring: tr('theSelectedSuppliersHaveLinkedRecurringExpenses'),
            in_use_expenses_and_recurring: tr('cannotDeleteTheSelectedSuppliersBecauseThey2'),
            system_protected: tr('theSystemSupplierCannotBeEditedOr')
        }
    };

    return <div className="grid supplier-page-content">
        <SupplierEditModalController categories={categoryOptions}/>
        <div className="toolbar-card toolbar-card-wrap">
            <div>
                <h2>{tr('suppliers')}</h2><p className="muted">{tr('suppliersUsedWhenEnteringExpenses')}</p>

            </div>
            <div className="toolbar-actions">
                <NewSupplierPanel initialOpen={inputDefault(filters, 'new') === '1'} categories={categoryOptions}/>
            </div>
        </div>

        <ActionFeedbackBanner
            searchParams={rawFilters}
            savedMessages={flashMessages.savedMessages}
            errorMessages={flashMessages.errorMessages}
            defaultSavedMessage={tr('operationCompleted')}
            defaultErrorMessage={tr('unableToCompleteTheOperation')}
        />

        <div className="card record-list-card record-list-grid fixed">
            <div className="list-heading recurring-list-heading entity-list-heading">
                <div>
                    <div className="info-title-row">
                        <h2 className="hidden-sm-up">{tr('suppliers')}</h2>
                        <h2 className="hidden-sm-down">{tr('supplierList')}</h2>
                        <InfoHint compactOnly title={tr('supplierList')}>{tr('suppliersUsedWhenEnteringExpenses')}</InfoHint></div>
                    <p className="muted">{tr('resultsShown')} {filteredSupplierRows.length}</p>
                </div>

            </div>
            <LiveSearch name="businessName" label={tr('searchSuppliers')} placeholder={tr('nameOrBusinessName')}/>

            {activeFilterItems.length ? <div className="recurring-active-filters">
                <div>
                    <span className="recurring-active-filters-title">{tr('activeFilters')}</span>
                    <div className="recurring-active-filter-tags">
                        {activeFilterItems.map(item =>
                            <span className="badge"
                                  key={`${item.label}-${item.value}`}><strong>{item.label}:</strong> {item.value}</span>)}
                    </div>
                </div>
                <Link className="btn btn-xs btn-neutral recurring-active-filters-reset" href="/suppliers"><span
                    className="btn-icon">×</span> {tr('reset')}</Link>
            </div> : null}

            <script dangerouslySetInnerHTML={{
                __html: `

      `
            }}/>

            <BulkSelectionController/>

            <form id="supplierBulkForm" action={`/api/suppliers/bulk?returnTo=${returnTo}`} method="post"
                  className="bulk-actions-bar grouped-bulk-actions-bar party-bulk-actions-bar confirm-bulk-form"
                  data-bulk-button-group="true">
                <label className="bulk-select-all-inline">
                    <input type="checkbox" className="bulk-select-all" data-bulk-target="supplierBulkForm"
                           aria-label={tr('selectAllVisibleSuppliers')}/>
                </label>
                <div className="bulk-action-buttons btn-group">
                    <details className="bulk-action-menu bulk-action-menu-disabled" data-bulk-menu
                             data-bulk-form="supplierBulkForm">
                        <summary className="bulk-action-trigger" aria-label={tr('bulkActions')}>
                            <span className="btn-icon" aria-hidden="true">⚙</span><span className="bulk-label">{tr('actions')}</span>
                        </summary>
                        <div className="bulk-action-menu-panel">
                            <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="export_csv"
                                    formAction="/api/exports/suppliers" formMethod="post"
                                    data-confirm-label={tr('exportData')}>
                                <span className="btn-icon">⇩</span><span>{tr('exportData')}</span>
                            </button>
                            <button className="btn btn-lg btn-option danger-menu-item" type="submit" name="bulkAction"
                                    value="delete">
                                <span className="btn-icon">🗑</span><span
                                className="hidden-sm-down">{tr('removeSelected')}</span>
                            </button>
                        </div>
                    </details>
                    <div className="bulk-direct-actions" data-bulk-direct-actions data-bulk-form="supplierBulkForm"
                         data-edit-base="/suppliers/" data-return-to={returnTo}>
                        <a href="#" className="bulk-direct-link is-disabled" data-bulk-edit aria-disabled="true"><span
                            className="btn-icon">✎</span><span className="hidden-sm-down">{tr('edit')}</span></a>
                        <SearchExportButton entity="suppliers" returnTo={returnTo} disabled={filteredSupplierRows.length === 0}/>

                    </div>
                </div>
                <div className="bulk-inner-container">
                    <button className="bulk-direct-link btn btn-lg btn-primary bulk-add-link entity-bar-add" type="button"
                            data-bulk-new data-supplier-new data-floating-label="Fornitore">
                        <span className="btn-icon btn-icon-add">＋</span>
                        <span className="hidden-sm-down">{tr('supplier')}</span>
                    </button>
                    <SupplierFiltersDrawer filters={filters}/>
                </div>
            </form>
            <SortableTableController/>

            <div className="party-mobile-list mobile-record-list" aria-label={tr('mobileSupplierList')}>
                {mobileSortedSupplierRows.map(({
                                                   supplier,
                                                   openExpensesCount,
                                                   amountToPay,
                                                   annualOrdersCount,
                                                   annualPurchasedAmount
                                               }) => {
                    const detailHref = `/suppliers/${supplier.id}?returnTo=${encodeURIComponent(supplierListHref)}`;
                    return <div
                        className={amountToPay > 0 ? "party-mobile-item mobile-record-item mobile-record-item-overdue" : "party-mobile-item mobile-record-item"}
                        key={`mobile-supplier-${supplier.id}`}>
                        <div className="mobile-record-select">
                            <input form="supplierBulkForm" type="checkbox" name="ids" value={supplier.id}
                                   aria-label={tr('selectSupplier', {v0: supplier.businessName})}
                                   disabled={Boolean(supplier.systemRole)}/>
                        </div>
                        <Link className="mobile-record-link party-mobile-link" href={detailHref}>
                            <div className="mobile-record-main">
                                <div className="mobile-record-title-row">
                                    <div className="mobile-record-title-left">
                                        <strong>{supplier.businessName}</strong>
                                    </div>
                                    <div className="mobile-record-title-right">
                                        <span
                                            className={amountToPay > 0 ? 'text-warning' : 'text-ok'}>{euro(amountToPay, locale)}</span>
                                    </div>
                                </div>
                                <div className="mobile-record-subtitle">
                                    {supplier.systemRole ? <span className="badge">System</span> : null}&nbsp;
                                    <span
                                        className="party-mobile-row-grow">{supplier.alias || tr('noContactPerson')}</span>
                                    <span
                                        className="party-mobile-row-grow text-right"><strong>{openExpensesCount}</strong> {tr('outstandingOrders', {count: openExpensesCount})}</span>
                                </div>
                                <div className="mobile-record-meta">
                                    <span className="party-mobile-row"><strong
                                        className="badge color-badge tone-insurance">{euro(annualPurchasedAmount, locale)}</strong> {tr('spent')} {currentYear}</span>
                                    <div className="party-mobile-row-right">
                                        <span
                                            className="badge badge-color">{annualOrdersCount} {tr('orders2', {count: annualOrdersCount})} {currentYear}</span>
                                    </div>
                                    {/*<span>{euro(annualPurchasedAmount)} acquistati {currentYear}</span>*/}
                                    {/*{supplier.email ? <span>{supplier.email}</span> : null}*/}
                                    {/*{supplier.pec ? <span>PEC</span> : null}*/}
                                </div>
                            </div>
                        </Link>
                    </div>;
                })}
                {!filteredSupplierRows.length && <div className="record-empty-state">{tr('noSupplierFound')}</div>}
            </div>

            <div className="table-scroll">
                <table className="suppliers-table compact-suppliers-table" data-sortable-table
                       data-default-sort="business-name" data-default-sort-dir="asc">
                    <thead>
                    <tr>
                        <th className="cell-center">
                            <input type="checkbox" className="bulk-select-all" data-bulk-target="supplierBulkForm"
                                   aria-label={tr('selectAllSuppliers')}/>
                        </th>
                        <th data-sort-key="business-name">{tr('business')} <br/>{tr('name2')}</th>
                        <th data-sort-key="alias">{tr('contact2')}</th>
                        <th className="text-center" data-sort-key="open-count" data-sort-type="number">{tr('orders')} <br/>{tr('outstanding4')}
                        </th>
                        <th className="text-right supplier-amount-header" data-sort-key="open-amount"
                            data-sort-type="number">{tr('amount')} <br/>{tr('outstanding4')}
                        </th>
                        <th className="text-center" data-sort-key="annual-count" data-sort-type="number">{tr('orders')} <br/>{tr('year2')}
                        </th>
                        <th className="text-right" data-sort-key="annual-amount" data-sort-type="number">{tr('purchases')} <br/>{tr('year2')}
                        </th>
                    </tr>
                    </thead>
                    <tbody>
                    {filteredSupplierRows.map(({
                                                   supplier,
                                                   openExpensesCount,
                                                   amountToPay,
                                                   annualOrdersCount,
                                                   annualPurchasedAmount
                                               }) => {
                        return <tr
                            className={amountToPay > 0 ? "clickable-desktop-row supplier-row-attention" : "clickable-desktop-row"}
                            data-row-href={`/suppliers/${supplier.id}?returnTo=${encodeURIComponent(supplierListHref)}`}
                            data-sort-row
                            data-sort-business-name={supplier.businessName}
                            data-sort-alias={supplier.alias ?? ''}
                            data-sort-open-count={String(openExpensesCount)}
                            data-sort-open-amount={String(amountToPay)}
                            data-sort-annual-count={String(annualOrdersCount)}
                            data-sort-annual-amount={String(annualPurchasedAmount)}
                            tabIndex={0}
                            key={supplier.id}
                        >
                            <td className="cell-center">
                                <input form="supplierBulkForm" className="bulk-select-all" type="checkbox" name="ids"
                                       value={supplier.id} aria-label={tr('selectSupplier', {v0: supplier.businessName})}
                                       disabled={Boolean(supplier.systemRole)}/>
                            </td>
                            <td><strong>{supplier.businessName}</strong>{supplier.systemRole ?
                                <span className="badge ml-6">System</span> : null}</td>
                            <td>{supplier.alias ?? '-'}</td>
                            <td className="text-center">
                                <strong
                                    className={openExpensesCount > 0 ? 'text-warning' : ''}>{openExpensesCount}</strong>
                            </td>
                            <td className="text-right party-amount-cell">
                                <strong
                                    className={amountToPay > 0 ? 'text-warning' : 'text-ok'}>{euro(amountToPay, locale)}</strong>
                            </td>
                            <td className="text-center"><strong>{annualOrdersCount}</strong></td>
                            <td className="text-right party-amount-cell">
                                <strong
                                    className="badge color-badge tone-insurance">{euro(annualPurchasedAmount, locale)}</strong>
                            </td>
                        </tr>;
                    })}
                    {!filteredSupplierRows.length && <tr>
                        <td colSpan={7}>{tr('noSupplierFound')}</td>
                    </tr>}
                    </tbody>
                </table>
            </div>
        </div>
    </div>;
}
