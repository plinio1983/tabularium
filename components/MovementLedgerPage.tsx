import {accountingYear} from '@/lib/accounting-year';
import {getTranslations, getLocale} from 'next-intl/server';
import {useTranslations, useLocale} from 'next-intl';
import BackTrigger from '@/components/BackTrigger';
import ActionFeedbackBanner from './ActionFeedbackBanner';
import {ledgerExportLimit} from '@/lib/movement-ledger-export';
import MobileRecordViews, {MobileRecordCloseButton} from './MobileRecordViews';
import Link from 'next/link';
import {prisma} from '@/lib/prisma';
import {hasWorkspaceRole, workspaceOperationalRoles, requireWorkspace} from '@/lib/auth';
import {dateInputInTimeZone} from '@/lib/company-time';
import {formatCompactDate} from '@/lib/date-format';
import {
    ledgerFilters,
    type LedgerKind,
    ledgerPageSize,
    paramValue,
    type LedgerParams,
} from '@/lib/movement-ledger';
import {linkedListReturnHref} from '@/lib/linked-record-list';
import {filteredListHref} from '@/lib/live-search';
import {euro} from '@/lib/money';
import LiveSearch from './LiveSearch';
import SortableColumnHeader from './SortableColumnHeader';
import MovementLedgerFilters from './MovementLedgerFilters';

import {type Group, loadMovementLedger} from '@/lib/movement-ledger-data';

function Breakdown({title, rows, total}: { title: string; rows: Group[]; total: number }) {
    const tr = useTranslations('records');
    const locale = useLocale();
    return <section className="card ledger-breakdown"><h3>{title}</h3>
        {rows.length ? <table>
            <colgroup>
                <col style={{width: '34%'}}/>
                <col style={{width: '12%'}}/>
                <col style={{width: '34%'}}/>
                <col style={{width: '20%'}}/>
            </colgroup>
            <thead>
            <tr>
                <th scope="col">{tr('ledgerName')}</th>
                <th scope="col"><abbr title={tr('numberOfTransactions')}>{tr('no3')}</abbr></th>
                <th scope="col">{tr('amount')}</th>
                <th scope="col">{tr('share2')}</th>
            </tr>
            </thead>
            <tbody>{rows.map(row => {
                const share = total ? Number(row.total) / total * 100 : 0;
                return <tr key={row.id ?? 'none'}>
                    <th scope="row">
                        <span>{row.dimension === 'bank' && row.id === null ? tr('unspecified') : row.name}</span><span className="ledger-bar" aria-hidden="true"><span
                        style={{width: `${Math.max(0, Math.min(100, share))}%`}}/></span>
                    </th>
                    <td>{row.count}</td>
                    <td>{euro(Number(row.total), locale)}</td>
                    <td>{share.toLocaleString(locale, {maximumFractionDigits: 1})}%</td>
                </tr>;
            })}</tbody>
        </table> : <p className="muted">{tr('noTransactionsMatchTheSelectedFilters')}</p>}
    </section>;
}

export default async function MovementLedgerPage({kind, searchParams}: {
    kind: LedgerKind;
    searchParams?: Promise<LedgerParams>
}) {
    const tr = await getTranslations('records');
    const locale = await getLocale();
    const movementTypeLabels: Record<string, string> = {
        STANDARD: 'Standard', PAYROLL: tr('salary'), VAT_SETTLEMENT: tr('vatSettlement'),
        COUNTER: tr('ledgerCounterPurchase'), TAX_CONTRIBUTION: tr('taxesAndContributions'), CASH_REGISTER: tr('receipt4')
    };
    const isPayment = kind === 'payments';
    const path = isPayment ? '/expenses/payments' : '/incomes/credits';
    const documentPath = isPayment ? '/expenses' : '/incomes';
    const title = isPayment ? tr('payments') : tr('incomingPayments');
    const current = await requireWorkspace(path);
    const params = await searchParams ?? {};
    const year = String(accountingYear(current));
    const filters = ledgerFilters({...params, dateYear: params.dateYear || year}, dateInputInTimeZone(current.company.timeZone));
    const {
        summary,
        total,
        groups,
        options,
        channels,
        rows,
        page,
        pages
    } = await loadMovementLedger(prisma, kind, current.workspace.id, current.company.id, current.company.timeZone, filters);
    const origin = linkedListReturnHref(paramValue(params, 'listReturnTo'), path);
    const partyLabel = !isPayment ? tr('customer') : filters.supplierId !== null ? tr('supplier') : tr('employee');
    const partyId = isPayment ? filters.supplierId ?? filters.employeeId : filters.customerId;
    const party = partyId !== null ? rows[0]?.party || `#${partyId}` : '';
    const returnTo = filteredListHref(path, {...params, page: String(page), mobileList: '1'});
    const exportHref = filteredListHref(`/api/exports/${kind}`, {...params, exportFrom: filters.period.from, exportTo: filters.period.to, mobileList: '1'});
    const canExport = hasWorkspaceRole(current.membership.role, workspaceOperationalRoles);
    const exportButton = (compact: boolean) => canExport && summary.count > 0 ? <a className={`btn btn-lg btn-default${compact ? ' btn-icon-only' : ''}`} href={exportHref} data-bulk-search-export aria-label={tr('exportData')} title={tr('exportData')}>
        <span className="btn-icon" aria-hidden="true">⇩</span>{compact ? null : tr('exportData')}
    </a> : null;

    // Opening the compact list updates browser history without rerendering these server links.
    const pageHref = (next: number) => filteredListHref(path, {...params, page: String(next), mobileList: '1'});
    const sortHeader = (column: typeof filters.sort, label: string) => <SortableColumnHeader key={column} label={label}
                                                                                             direction={filters.sort === column ? filters.direction : undefined}
                                                                                             href={filteredListHref(path, {
                                                                                                 ...params,
                                                                                                 sort: column,
                                                                                                 direction: filters.sort === column && filters.direction === 'asc' ? 'desc' : 'asc',
                                                                                                 page: '1',
                                                                                                 mobileList: '1'
                                                                                             })}/>;
    const namedOptions = (dimension: string) => options.filter(item => item.dimension === dimension).map(item => ({
        id: Number(item.id),
        name: item.name
    })).sort((a, b) => a.name.localeCompare(b.name, 'it'));
    const types = options.filter(item => item.dimension === 'type').map(item => ({
        id: item.id,
        name: movementTypeLabels[item.id] ?? item.name
    }));
    const breakdown = (dimension: string) => groups.filter(row => row.dimension === dimension).sort((a, b) => Number(b.total) - Number(a.total));
    const dateLabel = (date: Date | null) => date ? formatCompactDate(dateInputInTimeZone(current.company.timeZone, date), locale) : tr('noDate');
    const interval = filters.dateMode === 'all' ? tr('allDates') : `${filters.period.from.split('-').reverse().join('/')} – ${filters.period.to.split('-').reverse().join('/')}`;
    const activeFilters = [
        {label: tr('period'), value: interval},
        {label: partyLabel, value: party},
        {label: tr('search2'), value: filters.search},
        {
            label: tr('method'),
            value: filters.methodId ? namedOptions('method').find(item => item.id === filters.methodId)?.name ?? String(filters.methodId) : ''
        },
        {
            label: tr('bankAccount'),
            value: filters.noBank ? tr('unspecified') : filters.bankId ? namedOptions('bank').find(item => item.id === filters.bankId)?.name ?? String(filters.bankId) : ''
        },
        {label: tr('type'), value: filters.type ? movementTypeLabels[filters.type] ?? filters.type : ''},
        {
            label: tr('salesChannel2'),
            value: filters.salesChannelId ? channels.find(item => item.id === filters.salesChannelId)?.name ?? String(filters.salesChannelId) : ''
        },
    ].filter(item => item.value);
    return <div className="grid movement-ledger-page">
        <MobileRecordViews kind={isPayment ? 'expense' : 'income'} title={tr('listOf', {v0: title.toLowerCase()})}
                           linkLabel={tr('view', {v0: title.toLowerCase()})} count={summary.count} summary={<>
            <div className="toolbar-card">
                <div><h2>{title}</h2><p
                    className="muted">{isPayment ? tr('paymentsRecordedAgainstExpensesIncludingSalaries') : tr('incomingPaymentsRecordedAgainstIncomeIncludingTill')}</p>

                </div>
                <div className="toolbar-actions">
                    <BackTrigger href={origin || documentPath}>
                        {origin ? tr('backTo', {v0: partyLabel.toLowerCase()}) : isPayment ? tr('backToExpenses') : tr('backToIncome')}
                    </BackTrigger><Link className="btn btn-lg btn-default"
                                 href={isPayment ? '/incomes/credits' : '/expenses/payments'}><span className="btn-icon"
                                                                                                    aria-hidden="true">{isPayment ? '↙' : '↗'}</span>{isPayment ? tr('incomingPayments') : tr('payments')}
                </Link></div>
            </div>
            <section className="card ledger-overview">
                <MovementLedgerFilters path={path} quick={filters.period.quick} year={filters.dateMode === 'all' || ['custom','last_30_days','last_90_days'].includes(filters.period.quick) ? year : String(filters.period.year)}
                                       from={filters.period.from} to={filters.period.to}
                                       methods={namedOptions('method')} banks={namedOptions('bank')} types={types}
                                       channels={channels}/>
                <p className="muted">{interval} · {current.company.name}</p>
                <div className="ledger-kpis">
                    <div><span>{tr('total')} {title.toLowerCase()}</span><strong>{euro(total, locale)}</strong></div>
                    <div><span>{tr('transactions')}</span><strong>{summary.count}</strong></div>
                    <div><span>{tr('averageAmount')}</span><strong>{euro(summary.count ? total / summary.count : 0, locale)}</strong>
                    </div>
                </div>
                <div className="recurring-active-filters">
                    <div>
                        <div className="flex justify-start align-start">
                            <span className="flex-grow recurring-active-filters-title">{tr('activeFilters')}</span>
                            <Link className="btn btn-xs btn-neutral recurring-active-filters-reset" href={path}
                                  scroll={false}><span className="btn-icon">×</span> {tr('reset')}</Link>
                        </div>
                        <div className="flex justify-end align-start">
                            <div className="recurring-active-filter-tags">{activeFilters.map(item =>
                                <span className="badge"
                                      key={item.label}><strong>{item.label}:</strong> {item.value}</span>)}</div>
                        </div>
                    </div>
                </div>
            </section>
            <div className="ledger-breakdowns">
                <Breakdown title={tr('byMethod')} rows={breakdown('method')} total={total}/><Breakdown
                title={tr('byBankAccount')} rows={breakdown('bank')} total={total}/>
            </div>
        </>}>
            <section className="card ledger-list">
                <div className="ledger-list-header mobile-record-list-header"><h3>{tr('listOf', {v0: title.toLowerCase()})}</h3>
                    <div id="ledger-list-filter-trigger" className="toolbar-actions">{exportButton(false)}</div>
                    <MobileRecordCloseButton/>
                </div>
                <ActionFeedbackBanner searchParams={params} errorMessages={{
                    export_limit: tr('youCanExportUpToTransactionsNarrow', {v0: ledgerExportLimit.toLocaleString(locale)}),
                    export_empty: tr('noTransactionsToExportForTheseFilters'),
                    export_failed: tr('exportFailedTryAgain')
                }}/>
                {party && <p className="muted">{partyLabel} · {party}</p>}
                <LiveSearch name="search" label={isPayment ? tr('searchPayments') : tr('searchIncomingPayments')}
                            placeholder={tr('nameDescriptionOrDocumentNumber')}/>
                <div className="ledger-list-results-row">
                    <p className="muted">{summary.count ? tr('showingOf', {v0: (page - 1) * ledgerPageSize + 1, v1: Math.min(page * ledgerPageSize, summary.count), v2: summary.count}) : tr('noTransactionsMatchTheSelectedFilters')}</p>
                    <div id="ledger-mobile-filter-trigger" className="toolbar-actions">{exportButton(true)}</div>
                </div>
                {rows.length ?
                    <div className="mobile-record-list ledger-mobile-list" aria-label={tr('listOf', {v0: title.toLowerCase()})}>
                        {rows.map(row => <div className="mobile-record-item" key={row.id}>
                            <Link className="mobile-record-link"
                                  href={`${documentPath}/${row.documentId}?returnTo=${encodeURIComponent(returnTo)}`}>
                                <div className="mobile-record-main">
                                    <div className="mobile-record-meta ledger-mobile-meta">
                                        <span className="ledger-mobile-reference" title={movementTypeLabels[row.type] ?? row.type}>{isPayment ? tr('expense4') : tr('income3')} #{row.documentId}</span>
                                        <span className="ledger-mobile-method" title={row.method}>
                                            <span aria-hidden="true">{row.methodIcon || '•'}</span>
                                            {row.method}
                                        </span>
                                        <span className="mobile-record-date">{dateLabel(row.date)}</span>
                                    </div>
                                    <div className="mobile-record-title-row">
                                        <strong title={row.party}>{row.party}</strong>
                                        <span className="ledger-mobile-amount">{euro(Number(row.amount), locale)}</span>
                                    </div>
                                    <div className="mobile-record-footer ledger-mobile-footer">
                                        <span className="ledger-mobile-description"
                                              title={row.description || tr('noDescription')}>{row.description || tr('noDescription')}</span>
                                        <span className="ledger-mobile-bank" title={row.bankId === null ? tr('unspecified') : row.bank}>{row.bankId === null ? tr('unspecified') : row.bank}</span>
                                    </div>
                                </div>
                            </Link>
                        </div>)}
                    </div> : null}
                {rows.length ? <table className="ledger-table">
                    <thead>
                    <tr>{sortHeader('date', tr('date'))}{sortHeader('party', isPayment ? tr('payee') : tr('customerChannel'))}{sortHeader('description', tr('description'))}{sortHeader('method', tr('method'))}{sortHeader('bank', tr('bankAccount'))}{sortHeader('amount', tr('amount'))}{sortHeader('documentId', tr('doc'))}</tr>
                    </thead>
                    <tbody>{rows.map(row => <tr key={row.id}>
                        <td data-label={tr('date')}>{dateLabel(row.date)}</td>
                        <td data-label={isPayment ? tr('payee') : tr('customerChannel')}>{row.party}</td>
                        <td data-label={tr('description')}>{row.description || '—'}<small>{movementTypeLabels[row.type] ?? row.type}</small>
                        </td>
                        <td data-label={tr('method')} className="text-nowrap">
                            <span aria-hidden="true">{row.methodIcon || '•'}</span>&nbsp; {row.method}
                        </td>
                        <td data-label={tr('bankAccount')}>{row.bankId === null ? tr('unspecified') : row.bank}</td>
                        <td data-label={tr('amount')} className="text-nowrap"><strong>{euro(Number(row.amount), locale)}</strong></td>
                        <td data-label={tr('document')}>
                            <Link href={`${documentPath}/${row.documentId}?returnTo=${encodeURIComponent(returnTo)}`}>
                                <span className="hidden-sm-down">{tr('open')} </span>
                                {isPayment ? tr('expense2') : tr('income5')} #{row.documentId}
                            </Link>
                        </td>
                    </tr>)}</tbody>
                </table> : null}
                {pages > 1 ? <nav className="ledger-pagination" aria-label={tr('transactionPages')}>{page > 1 ?
                    <Link className="btn btn-lg btn-default" href={pageHref(page - 1)} scroll={false}>
                        <span className="btn-icon" aria-hidden="true">←</span>{tr('prev')}
                    </Link> :
                    <span/>}
                    <span>{tr('page')} {page} {tr('of')} {pages}</span>{page < pages ?
                        <Link className="btn btn-lg btn-default" href={pageHref(page + 1)} scroll={false}>{tr('next2')}
                            <span className="btn-icon" aria-hidden="true">→</span></Link> :
                        <span/>}</nav> : null}
            </section>
        </MobileRecordViews>
    </div>;
}
