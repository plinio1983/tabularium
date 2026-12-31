import {getTranslations, getLocale} from 'next-intl/server';
import {matchesPartySearch} from '@/lib/entity-list-search';
import SearchExportButton from '@/components/SearchExportButton';
import InfoHint from '@/components/InfoHint';
import Link from 'next/link';
import {requireWorkspace} from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import {euro} from '@/lib/money';
import {stripFlashRecord, stripFlashSearchParams} from '@/lib/flash';
import NewClientPanel from '@/components/NewClientPanel';
import ClientEditModalController from '@/components/ClientEditModalController';
import ClientFiltersDrawer from '@/components/ClientFiltersDrawer';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import SortableTableController from '@/components/SortableTableController';
import BulkSelectionController from '@/components/BulkSelectionController';
import ClickableDesktopRows from '@/components/ClickableDesktopRows';
import LiveSearch from '@/components/LiveSearch';
import {incomeCreditSummary} from '@/lib/income-credits';
import {yearMonthInTimeZone} from '@/lib/company-time';

const input = (filters: Record<string, string | string[] | undefined>, key: string) => {
    const item = filters[key];
    return Array.isArray(item) ? item[0] ?? '' : item ?? '';
};

export default async function ClientsPage({searchParams}: {
    searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const mobileSortOptions = [
        {value: 'businessName_asc', label: tr('businessNameAZ')}, {
            value: 'businessName_desc',
            label: tr('businessNameZA')
        },
        {value: 'openCount_desc', label: tr('mostOutstandingEntries')}, {
            value: 'openAmount_desc',
            label: tr('highestOutstandingAmount')
        },
        {value: 'annualCount_desc', label: tr('mostEntriesThisYear')}, {value: 'annualAmount_desc', label: tr('highestAnnualAmount')}
    ];
    const current = await requireWorkspace('/clients');
    const rawFilters = (await searchParams) ?? {};
    const filters = stripFlashRecord(rawFilters);
    const query = new URLSearchParams();
    Object.entries(filters).forEach(([key, item]) => Array.isArray(item) ? item.forEach(value => value && query.append(key, value)) : item && query.set(key, item));
    stripFlashSearchParams(query);
    const listHref = `/clients${query.size ? `?${query}` : ''}`;
    const returnTo = encodeURIComponent(listHref);
    const currentYear = yearMonthInTimeZone(current.company.timeZone).year;
    const [customers, salesChannels] = await Promise.all([
        prisma.customer.findMany({
            where: {
                workspaceId: current.workspace.id,
                ...(input(filters, 'businessName').trim() ? {
                    businessName: {
                        contains: input(filters, 'businessName').trim(),
                        mode: 'insensitive' as const
                    }
                } : {})
            },
            include: {incomes: {where: {companyId: current.company.id}, include: {credits: true}}},
            orderBy: {businessName: 'asc'}
        }),
        prisma.incomeSalesChannel.findMany({
            where: {workspaceId: current.workspace.id},
            orderBy: [{sortOrder: 'asc'}, {name: 'asc'}]
        })
    ]);
    const rows = customers.map(customer => {
        const open = customer.incomes.filter(income => !income.isCredited);
        const annual = customer.incomes.filter(income => income.billingYear === currentYear);
        return {
            customer,
            openCount: open.length,
            openAmount: open.reduce((sum, income) => sum + incomeCreditSummary(income).residual, 0),
            annualCount: annual.length,
            annualAmount: annual.reduce((sum, income) => sum + Number(income.amount), 0)
        };
    }).filter(({customer}) => matchesPartySearch(customer, filters, 'clients'));
    const mobileSort = input(filters, 'mobileSort') || 'businessName_asc';
    const sortedRows = [...rows].sort((a, b) => {
        if (mobileSort === 'businessName_desc') return b.customer.businessName.localeCompare(a.customer.businessName, 'it');
        if (mobileSort === 'openCount_desc') return b.openCount - a.openCount;
        if (mobileSort === 'openAmount_desc') return b.openAmount - a.openAmount;
        if (mobileSort === 'annualCount_desc') return b.annualCount - a.annualCount;
        if (mobileSort === 'annualAmount_desc') return b.annualAmount - a.annualAmount;
        return a.customer.businessName.localeCompare(b.customer.businessName, 'it');
    });
    const active = ['businessName', 'alias', 'email', 'vatNumber', 'taxCodeSdi', 'pec', 'iban', 'swift'].filter(key => input(filters, key));

    return <div className="grid client-page-content">
        <ClientEditModalController salesChannels={salesChannels}/><ClickableDesktopRows/><BulkSelectionController/>
        <div className="toolbar-card toolbar-card-wrap">
            <div>
                <h2>{tr('customers')}</h2><p className="muted">{tr('customersUsedWhenEnteringIncome')}</p>

            </div>
            <div className="toolbar-actions">
                <button className="btn btn-lg btn-primary" type="button" data-client-new><span
                    className="btn-icon btn-icon-add">＋</span> {tr('newCustomer')}
                </button>
            </div>
        </div>
        <NewClientPanel initialOpen={input(filters, 'new') === '1'} salesChannels={salesChannels}/>
        <ActionFeedbackBanner searchParams={rawFilters} savedMessages={{
            created: tr('customerCreated'),
            updated: tr('customerUpdated'),
            deleted: tr('customerDeleted'),
            bulk_deleted: tr('customersDeleted')
        }} errorMessages={{
            not_found: tr('customerNotFound'),
            in_use: tr('thisCustomerHasLinkedIncome'),
            system_protected: tr('theDefaultCustomerCannotBeDeleted'),
            invalid_sales_channel: tr('theSelectedSalesChannelIsInvalid')
        }} defaultSavedMessage={tr('operationCompleted')} defaultErrorMessage={tr('unableToCompleteTheOperation')}/>
        <div className="card record-list-card record-list-grid">
            <div className="list-heading recurring-list-heading entity-list-heading">
                <div>
                    <div className="info-title-row">
                        <h2 className="hidden-sm-up">{tr('customers')}</h2>
                        <h2 className="hidden-sm-down">{tr('customerList')}</h2>

                        <InfoHint compactOnly title={tr('customerList')}>{tr('customersUsedWhenEnteringIncome')}</InfoHint></div>
                    <p className="muted">{tr('resultsShown')} {rows.length}</p></div>

            </div>
            <LiveSearch name="businessName" label={tr('searchCustomers')} placeholder={tr('nameOrBusinessName')}/>
            {active.length ? <div className="recurring-active-filters">
                <div><span className="recurring-active-filters-title">{tr('activeFilters')}</span>
                    <div className="recurring-active-filter-tags">{active.map(key =>
                        <span className="badge" key={key}><strong>{key}:</strong> {input(filters, key)}</span>)}</div>
                </div>
                <Link className="btn btn-xs btn-neutral recurring-active-filters-reset" href="/clients"><span
                    className="btn-icon">×</span> {tr('reset')}</Link>
            </div> : null}

            <form id="clientBulkForm" action={`/api/clients/bulk?returnTo=${returnTo}`} method="post"
                  className="bulk-actions-bar grouped-bulk-actions-bar party-bulk-actions-bar confirm-bulk-form"
                  data-bulk-button-group="true">
                <label className="bulk-select-all-inline">
                    <input type="checkbox" className="bulk-select-all" data-bulk-target="clientBulkForm"
                           aria-label={tr('selectAllVisibleCustomers')}/>
                </label>
                <div className="bulk-action-buttons btn-group">
                    <details className="bulk-action-menu bulk-action-menu-disabled" data-bulk-menu
                             data-bulk-form="clientBulkForm">
                        <summary className="bulk-action-trigger" aria-label={tr('bulkActions')}>
                            <span className="btn-icon" aria-hidden="true">⚙</span><span className="bulk-label">{tr('actions')}</span>
                        </summary>
                        <div className="bulk-action-menu-panel">
                            <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="export_csv"
                                    formAction="/api/exports/clients" formMethod="post"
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
                    <div className="bulk-direct-actions" data-bulk-direct-actions data-bulk-form="clientBulkForm"
                         data-edit-trigger-attr="data-client-edit-id">
                        <a href="#" className="bulk-direct-link is-disabled" data-bulk-edit aria-disabled="true"><span
                            className="btn-icon">✎</span><span className="hidden-sm-down">{tr('edit')}</span></a>
                        <SearchExportButton entity="clients" returnTo={returnTo} disabled={rows.length === 0}/>

                    </div>
                </div>
                <div className="bulk-inner-container">
                    <button className="bulk-direct-link btn btn-lg bulk-add-link btn-primary entity-bar-add" type="button"
                            data-bulk-new data-client-new data-floating-label="Cliente">
                        <span className="btn-icon btn-icon-add">＋</span><span className="hidden-sm-down">{tr('customer')}</span>
                    </button>
                    <ClientFiltersDrawer filters={filters}/>
                </div>
            </form>
            <SortableTableController/>
            <div className="party-mobile-list mobile-record-list" aria-label={tr('mobileCustomerList')}>{sortedRows.map(({
                                                                                                                         customer,
                                                                                                                         openCount,
                                                                                                                         openAmount,
                                                                                                                         annualCount,
                                                                                                                         annualAmount
                                                                                                                     }) =>
                <div
                    className={openCount ? 'party-mobile-item mobile-record-item mobile-record-item-overdue' : 'party-mobile-item mobile-record-item'}
                    key={customer.id}>
                    <div className="mobile-record-select">
                        <input form="clientBulkForm" type="checkbox" name="ids" value={customer.id}
                               disabled={Boolean(customer.systemRole)}/>
                    </div>
                    <Link className="mobile-record-link party-mobile-link"
                          href={`/clients/${customer.id}?returnTo=${returnTo}`}>
                        <div className="mobile-record-main">
                            <div className="mobile-record-title-row">
                                <div className="mobile-record-title-left">
                                    <strong>{customer.businessName}</strong>
                                    {/*{customer.systemRole ? <span className="badge">Sistema</span> : null}*/}
                                </div>
                                <div className="mobile-record-title-right">
                                    <span className={openAmount ? 'text-warning' : 'text-ok'}>{euro(openAmount, locale)}</span>
                                </div>
                            </div>
                            <div className="mobile-record-subtitle">
                                <span
                                    className="party-mobile-row-grow">{customer.alias || tr('noContactPerson')}</span><span
                                className="party-mobile-row-grow text-right"><strong>{openCount}</strong> {tr('outstandingEntries', {count: openCount})}</span>
                            </div>
                            <div className="mobile-record-meta">
                                <span className="party-mobile-row-grow">
                                    <strong
                                        className="badge color-badge tone-insurance">{euro(annualAmount, locale)}</strong> {tr('inIncomeIn')} {currentYear}
                                </span>
                                <span className="badge badge-color">{annualCount} {tr('annualIncomeEntries', {count: annualCount})} {currentYear}</span>
                            </div>
                        </div>
                    </Link></div>)}{!rows.length ?
                <div className="record-empty-state">{tr('noCustomerFound')}</div> : null}</div>
            <div className="table-scroll">
                <table className="suppliers-table compact-suppliers-table" data-sortable-table
                       data-default-sort="business-name" data-default-sort-dir="asc">
                    <thead>
                    <tr>
                        <th className="cell-center">
                            <input type="checkbox" className="bulk-select-all" data-bulk-target="clientBulkForm"/></th>
                        <th data-sort-key="business-name">{tr('business')}<br/>{tr('name')}</th>
                        <th data-sort-key="alias">{tr('contact2')}</th>
                        <th className="text-center" data-sort-key="open-count" data-sort-type="number">{tr('income4')}<br/>{tr('pending3')}
                        </th>
                        <th className="" data-sort-key="open-amount" data-sort-type="number">{tr('amount')}<br/>{tr('pending4')}
                        </th>
                        <th className="text-center" data-sort-key="annual-count" data-sort-type="number">{tr('orders')}<br/>{tr('year2')}
                        </th>
                        <th className="text-right" data-sort-key="annual-amount" data-sort-type="number">{tr('income4')}<br/>{tr('year2')}
                        </th>
                    </tr>
                    </thead>
                    <tbody>{rows.map(({customer, openCount, openAmount, annualCount, annualAmount}) =>
                        <tr className="clickable-desktop-row"
                            data-row-href={`/clients/${customer.id}?returnTo=${returnTo}`} data-sort-row
                            data-sort-business-name={customer.businessName} data-sort-alias={customer.alias ?? ''}
                            data-sort-open-count={openCount} data-sort-open-amount={openAmount}
                            data-sort-annual-count={annualCount} data-sort-annual-amount={annualAmount} tabIndex={0}
                            key={customer.id}>
                            <td className="cell-center customer-mobile-select">
                                <input form="clientBulkForm" type="checkbox" name="ids" value={customer.id}
                                       disabled={Boolean(customer.systemRole)}/>
                            </td>
                            <td>
                                <strong>{customer.businessName}</strong>
                                {/*{customer.systemRole ? <span className="badge">Sistema</span> : null}*/}
                            </td>
                            <td>{customer.alias ?? '-'}</td>
                            <td className="text-center">
                                <strong className={openCount ? 'text-warning' : ''}>{openCount}</strong></td>
                            <td className="party-amount-cell">
                                <strong className={openAmount ? 'text-warning' : 'text-ok'}>{euro(openAmount, locale)}</strong>
                            </td>
                            <td className="text-center">
                                <strong>{annualCount}</strong>
                            </td>
                            <td className="text-right party-amount-cell">
                                <strong className="badge color-badge tone-insurance">{euro(annualAmount, locale)}</strong>
                            </td>
                        </tr>)}{!rows.length ? <tr>
                        <td colSpan={7}>{tr('noCustomerFound')}</td>
                    </tr> : null}</tbody>
                </table>
            </div>
        </div>
    </div>;
}
