import BackTrigger from '@/components/BackTrigger';
import ActionFeedbackBanner from './ActionFeedbackBanner';
import {ledgerExportLimit} from '@/lib/movement-ledger-export';
import MobileRecordViews, {MobileRecordCloseButton} from './MobileRecordViews';
import Link from 'next/link';
import {prisma} from '@/lib/prisma';
import {hasWorkspaceRole, workspaceOperationalRoles, requireWorkspace} from '@/lib/auth';
import {dateInputInTimeZone} from '@/lib/company-time';
import {formatItalianCompactDate} from '@/lib/date-format';
import {
    ledgerFilters,
    type LedgerKind,
    ledgerPageSize,
    paramValue,
    type LedgerParams,
    movementTypeLabels
} from '@/lib/movement-ledger';
import {linkedListReturnHref} from '@/lib/linked-record-list';
import {filteredListHref} from '@/lib/live-search';
import {euro} from '@/lib/money';
import LiveSearch from './LiveSearch';
import SortableColumnHeader from './SortableColumnHeader';
import MovementLedgerFilters from './MovementLedgerFilters';

import {type Group, loadMovementLedger} from '@/lib/movement-ledger-data';

function Breakdown({title, rows, total}: { title: string; rows: Group[]; total: number }) {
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
                <th scope="col">Nome</th>
                <th scope="col"><abbr title="Numero di movimenti">N.</abbr></th>
                <th scope="col">Importo</th>
                <th scope="col">Quota</th>
            </tr>
            </thead>
            <tbody>{rows.map(row => {
                const share = total ? Number(row.total) / total * 100 : 0;
                return <tr key={row.id ?? 'none'}>
                    <th scope="row">
                        <span>{row.name}</span><span className="ledger-bar" aria-hidden="true"><span
                        style={{width: `${Math.max(0, Math.min(100, share))}%`}}/></span>
                    </th>
                    <td>{row.count}</td>
                    <td>{euro(Number(row.total))}</td>
                    <td>{share.toLocaleString('it-IT', {maximumFractionDigits: 1})}%</td>
                </tr>;
            })}</tbody>
        </table> : <p className="muted">Nessun movimento per i filtri selezionati.</p>}
    </section>;
}

export default async function MovementLedgerPage({kind, searchParams}: {
    kind: LedgerKind;
    searchParams?: Promise<LedgerParams>
}) {
    const isPayment = kind === 'payments';
    const path = isPayment ? '/expenses/payments' : '/incomes/credits';
    const documentPath = isPayment ? '/expenses' : '/incomes';
    const title = isPayment ? 'Pagamenti' : 'Accrediti';
    const current = await requireWorkspace(path);
    const params = await searchParams ?? {};
    const filters = ledgerFilters(params, dateInputInTimeZone(current.company.timeZone));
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
    const partyLabel = !isPayment ? 'Cliente' : filters.supplierId !== null ? 'Fornitore' : 'Dipendente';
    const partyId = isPayment ? filters.supplierId ?? filters.employeeId : filters.customerId;
    const party = partyId !== null ? rows[0]?.party || `#${partyId}` : '';
    const returnTo = filteredListHref(path, {...params, page: String(page), mobileList: '1'});
    const exportHref = filteredListHref(`/api/exports/${kind}`, {...params, exportFrom: filters.period.from, exportTo: filters.period.to, mobileList: '1'});
    const canExport = hasWorkspaceRole(current.membership.role, workspaceOperationalRoles);
    const exportButton = (compact: boolean) => canExport && summary.count > 0 ? <a className={`btn btn-lg btn-default${compact ? ' btn-icon-only' : ''}`} href={exportHref} data-bulk-search-export aria-label="Esporta dati" title="Esporta dati">
        <span className="btn-icon" aria-hidden="true">⇩</span>{compact ? null : 'Esporta dati'}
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
    const dateLabel = (date: Date | null) => date ? formatItalianCompactDate(dateInputInTimeZone(current.company.timeZone, date)) : 'Senza data';
    const interval = filters.dateMode === 'all' ? 'Tutte le date' : `${filters.period.from.split('-').reverse().join('/')} – ${filters.period.to.split('-').reverse().join('/')}`;
    const activeFilters = [
        {label: 'Periodo', value: interval},
        {label: partyLabel, value: party},
        {label: 'Ricerca', value: filters.search},
        {
            label: 'Metodo',
            value: filters.methodId ? namedOptions('method').find(item => item.id === filters.methodId)?.name ?? String(filters.methodId) : ''
        },
        {
            label: 'Banca / conto',
            value: filters.noBank ? 'Non specificato' : filters.bankId ? namedOptions('bank').find(item => item.id === filters.bankId)?.name ?? String(filters.bankId) : ''
        },
        {label: 'Tipo', value: filters.type ? movementTypeLabels[filters.type] ?? filters.type : ''},
        {
            label: 'Canale di vendita',
            value: filters.salesChannelId ? channels.find(item => item.id === filters.salesChannelId)?.name ?? String(filters.salesChannelId) : ''
        },
    ].filter(item => item.value);
    return <div className="grid movement-ledger-page">
        <MobileRecordViews kind={isPayment ? 'expense' : 'income'} title={`Lista ${title.toLowerCase()}`}
                           linkLabel={`Visualizza ${title.toLowerCase()}`} count={summary.count} summary={<>
            <div className="toolbar-card">
                <div><h2>{title}</h2><p
                    className="muted">{isPayment ? 'Pagamenti registrati sulle spese, compresi gli stipendi.' : 'Accrediti registrati sulle entrate, inclusi gli scontrini.'}</p>

                </div>
                <div className="toolbar-actions">
                    <BackTrigger href={origin || documentPath}>
                        {origin ? `Torna al ${partyLabel.toLowerCase()}` : isPayment ? 'Torna a Spese' : 'Torna a Entrate'}
                    </BackTrigger><Link className="btn btn-lg btn-default"
                                 href={isPayment ? '/incomes/credits' : '/expenses/payments'}><span className="btn-icon"
                                                                                                    aria-hidden="true">{isPayment ? '↙' : '↗'}</span>{isPayment ? 'Accrediti' : 'Pagamenti'}
                </Link></div>
            </div>
            <section className="card ledger-overview">
                <MovementLedgerFilters path={path} quick={filters.period.quick} year={String(filters.period.year)}
                                       from={filters.period.from} to={filters.period.to}
                                       methods={namedOptions('method')} banks={namedOptions('bank')} types={types}
                                       channels={channels}/>
                <p className="muted">{interval} · {current.company.name}</p>
                <div className="ledger-kpis">
                    <div><span>Totale {title.toLowerCase()}</span><strong>{euro(total)}</strong></div>
                    <div><span>Movimenti</span><strong>{summary.count}</strong></div>
                    <div><span>Importo medio</span><strong>{euro(summary.count ? total / summary.count : 0)}</strong>
                    </div>
                </div>
                <div className="recurring-active-filters">
                    <div>
                        <div className="flex justify-start align-start">
                            <span className="flex-grow recurring-active-filters-title">Filtri attivi</span>
                            <Link className="btn btn-xs btn-neutral recurring-active-filters-reset" href={path}
                                  scroll={false}><span className="btn-icon">×</span> Reset</Link>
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
                <Breakdown title="Per metodo" rows={breakdown('method')} total={total}/><Breakdown
                title="Per banca / conto" rows={breakdown('bank')} total={total}/>
            </div>
        </>}>
            <section className="card ledger-list">
                <div className="ledger-list-header mobile-record-list-header"><h3>Lista {title.toLowerCase()}</h3>
                    <div id="ledger-list-filter-trigger" className="toolbar-actions">{exportButton(false)}</div>
                    <MobileRecordCloseButton/>
                </div>
                <ActionFeedbackBanner searchParams={params} errorMessages={{
                    export_limit: `Esporta al massimo ${ledgerExportLimit.toLocaleString('it-IT')} movimenti. Restringi i filtri e riprova.`,
                    export_empty: 'Nessun movimento da esportare per i filtri selezionati.',
                    export_failed: 'Esportazione non completata. Riprova.'
                }}/>
                {party && <p className="muted">{partyLabel} · {party}</p>}
                <LiveSearch name="search" label={isPayment ? 'Cerca pagamento' : 'Cerca accredito'}
                            placeholder="Nome, descrizione o numero del documento"/>
                <div className="ledger-list-results-row">
                    <p className="muted">{summary.count ? `Mostrati ${(page - 1) * ledgerPageSize + 1}–${Math.min(page * ledgerPageSize, summary.count)} di ${summary.count}` : 'Nessun movimento per i filtri selezionati.'}</p>
                    <div id="ledger-mobile-filter-trigger" className="toolbar-actions">{exportButton(true)}</div>
                </div>
                {rows.length ?
                    <div className="mobile-record-list ledger-mobile-list" aria-label={`Lista ${title.toLowerCase()}`}>
                        {rows.map(row => <div className="mobile-record-item" key={row.id}>
                            <Link className="mobile-record-link"
                                  href={`${documentPath}/${row.documentId}?returnTo=${encodeURIComponent(returnTo)}`}>
                                <div className="mobile-record-main">
                                    <div className="mobile-record-meta ledger-mobile-meta">
                                        <span className="ledger-mobile-reference" title={movementTypeLabels[row.type] ?? row.type}>{isPayment ? 'Spesa' : 'Entrata'} #{row.documentId}</span>
                                        <span className="ledger-mobile-method" title={row.method}>
                                            <span aria-hidden="true">{row.methodIcon || '•'}</span>
                                            {row.method}
                                        </span>
                                        <span className="mobile-record-date">{dateLabel(row.date)}</span>
                                    </div>
                                    <div className="mobile-record-title-row">
                                        <strong title={row.party}>{row.party}</strong>
                                        <span className="ledger-mobile-amount">{euro(Number(row.amount))}</span>
                                    </div>
                                    <div className="mobile-record-footer ledger-mobile-footer">
                                        <span className="ledger-mobile-description"
                                              title={row.description || 'Nessuna descrizione'}>{row.description || 'Nessuna descrizione'}</span>
                                        <span className="ledger-mobile-bank" title={row.bank}>{row.bank}</span>
                                    </div>
                                </div>
                            </Link>
                        </div>)}
                    </div> : null}
                {rows.length ? <table className="ledger-table">
                    <thead>
                    <tr>{sortHeader('date', 'Data')}{sortHeader('party', isPayment ? 'Beneficiario' : 'Cliente / canale')}{sortHeader('description', 'Descrizione')}{sortHeader('method', 'Metodo')}{sortHeader('bank', 'Banca / conto')}{sortHeader('amount', 'Importo')}{sortHeader('documentId', 'Doc.')}</tr>
                    </thead>
                    <tbody>{rows.map(row => <tr key={row.id}>
                        <td data-label="Data">{dateLabel(row.date)}</td>
                        <td data-label={isPayment ? 'Beneficiario' : 'Cliente / canale'}>{row.party}</td>
                        <td data-label="Descrizione">{row.description || '—'}<small>{movementTypeLabels[row.type] ?? row.type}</small>
                        </td>
                        <td data-label="Metodo" className="text-nowrap">
                            <span aria-hidden="true">{row.methodIcon || '•'}</span>&nbsp; {row.method}
                        </td>
                        <td data-label="Banca / conto">{row.bank}</td>
                        <td data-label="Importo" className="text-nowrap"><strong>{euro(Number(row.amount))}</strong></td>
                        <td data-label="Documento">
                            <Link href={`${documentPath}/${row.documentId}?returnTo=${encodeURIComponent(returnTo)}`}>
                                <span className="hidden-sm-down">Apri </span>
                                {isPayment ? 'spesa' : 'entrata'} #{row.documentId}
                            </Link>
                        </td>
                    </tr>)}</tbody>
                </table> : null}
                {pages > 1 ? <nav className="ledger-pagination" aria-label="Pagine movimenti">{page > 1 ?
                    <Link className="btn btn-lg btn-default" href={pageHref(page - 1)} scroll={false}>
                        <span className="btn-icon" aria-hidden="true">←</span>Prec.
                    </Link> :
                    <span/>}
                    <span>Pagina {page} di {pages}</span>{page < pages ?
                        <Link className="btn btn-lg btn-default" href={pageHref(page + 1)} scroll={false}>Succ.
                            <span className="btn-icon" aria-hidden="true">→</span></Link> :
                        <span/>}</nav> : null}
            </section>
        </MobileRecordViews>
    </div>;
}
