import SearchExportButton from '@/components/SearchExportButton';
import InfoHint from '@/components/InfoHint';
import {weekdayLabel} from '@/lib/recurring-cadence';
import {RecurringStateBadge, RecurringStateCard} from '@/components/RecurringStateProvider';
import RecurringStateToggle from '@/components/RecurringStateToggle';
import {filteredListHref} from '@/lib/live-search';
import LiveSearch from '@/components/LiveSearch';
import Link from 'next/link';
import BulkSelectionController from '@/components/BulkSelectionController';
import RecurringIncomeBulkEditModal from '@/components/RecurringIncomeBulkEditModal';
import RecurringIncomeFiltersDrawer from '@/components/RecurringIncomeFiltersDrawer';
import {euro} from '@/lib/money';
import {badgeClass} from '@/lib/expense-ui';
import {compareDate, compareNumber, compareText} from '@/lib/mobile-sort';

const cadenceLabels: Record<string, string> = {
    WEEKLY: 'Settimanale', MONTHLY: 'Ogni mese', EVERY_2_MONTHS: 'Ogni 2 mesi', EVERY_3_MONTHS: 'Ogni 3 mesi',
    EVERY_6_MONTHS: 'Ogni 6 mesi', YEARLY: 'Annuale', EVERY_2_YEARS: 'Ogni 2 anni'
};
const billingLabels: Record<string, string> = {
    SAME_MONTH: 'Stesso mese', NEXT_MONTH: 'Mese successivo', CUSTOM_MONTH: 'Mese impostato'
};
const months = ['', 'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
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
    SAME_MONTH: {icon: 'M', className: 'tone-vat-22'}, NEXT_MONTH: {icon: '+1', className: 'tone-vat-10'},
    CUSTOM_MONTH: {icon: 'CAL', className: 'tone-vat-4'}
};
const sortOptions = [
    {value: 'active_desc', label: 'Attive prima'}, {value: 'startDate_asc', label: 'Inizio meno recente'},
    {value: 'startDate_desc', label: 'Inizio recente'}, {value: 'customer_asc', label: 'Cliente (A-Z)'},
    {value: 'customer_desc', label: 'Cliente (Z-A)'}, {value: 'description_asc', label: 'Descrizione (A-Z)'},
    {value: 'description_desc', label: 'Descrizione (Z-A)'}, {value: 'amount_desc', label: 'Importo alto'},
    {value: 'amount_asc', label: 'Importo basso'}, {value: 'cadence_asc', label: 'Cadenza (A-Z)'}
];

function dateLabel(value?: Date | string | null) {
    if (!value) return '-';
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? '-' : new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    }).format(date);
}

function inputDefault(filters: Record<string, string | string[] | undefined>, key: string) {
    const value = filters[key];
    return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function creditLabel(item: any) {
    if (item.cadence === 'WEEKLY') return weekdayLabel(item.creditDay);
    if (item.creditMonth) return `${item.creditDay ?? '-'} ${months[item.creditMonth] ?? ''}`;
    if (item.creditDay) return `Giorno ${item.creditDay}`;
    return '-';
}

export default function RecurringIncomesList({items, filters = {}, channels = [], methods = [], banks = []}: {
    items: any[];
    filters?: Record<string, string | string[] | undefined>;
    channels?: Array<{id: number; name: string; icon?: string | null}>;
    methods?: Array<{id: number; name: string}>;
    banks?: Array<{id: number; name: string}>;
}) {
    const returnTo = encodeURIComponent(filteredListHref('/recurring-incomes', filters));
    const mobileSort = inputDefault(filters, 'mobileSort') || sortOptions[0].value;
  const mobileSortedItems = [...items].sort((a, b) => {
        switch (mobileSort) {
            case 'startDate_asc':
                return compareDate(a.startDate, b.startDate, 'asc');
            case 'startDate_desc':
                return compareDate(a.startDate, b.startDate, 'desc');
            case 'customer_asc':
                return compareText(a.customer?.businessName, b.customer?.businessName, 'asc');
            case 'customer_desc':
                return compareText(a.customer?.businessName, b.customer?.businessName, 'desc');
            case 'description_asc':
                return compareText(a.description, b.description, 'asc');
            case 'description_desc':
                return compareText(a.description, b.description, 'desc');
            case 'amount_desc':
                return compareNumber(a.amount, b.amount, 'desc');
            case 'amount_asc':
                return compareNumber(a.amount, b.amount, 'asc');
            case 'cadence_asc':
                return compareText(a.cadence, b.cadence, 'asc');
            default:
                return compareNumber(Number(a.isActive), Number(b.isActive), 'desc') || compareDate(a.startDate, b.startDate, 'asc');
        }
  });
  const activeFilters = [
    inputDefault(filters, 'search') ? `Ricerca: ${inputDefault(filters, 'search')}` : '',
    inputDefault(filters, 'customer') ? `Cliente: ${inputDefault(filters, 'customer')}` : '',
    inputDefault(filters, 'description') ? `Descrizione: ${inputDefault(filters, 'description')}` : '',
    inputDefault(filters, 'isActive') ? `Stato: ${inputDefault(filters, 'isActive') === 'true' ? 'Attive' : 'Disattivate'}` : '',
    inputDefault(filters, 'cadence') ? `Cadenza: ${cadenceLabels[inputDefault(filters, 'cadence')] ?? inputDefault(filters, 'cadence')}` : '',
    inputDefault(filters, 'isAutomaticCredit') ? `Accredito: ${inputDefault(filters, 'isAutomaticCredit') === 'true' ? 'Automatico' : 'Manuale'}` : ''
  ].filter(Boolean);

    const formId = 'recurringIncomeBulkForm';
    return <section className="card record-list-card record-list-grid recurring-expenses-card">
        <BulkSelectionController/>
        <RecurringIncomeBulkEditModal formId={formId} action={`/api/recurring-incomes/bulk?returnTo=${returnTo}`} channels={channels} methods={methods} banks={banks}/>
        <div className="list-heading recurring-list-heading mobile-page-title recurring-income-mobile-page-title">
            <div><div className="info-title-row"><h2>Entrate ricorrenti</h2><InfoHint compactOnly title="Entrate ricorrenti">Gestisci le regole che generano periodicamente gli incassi.</InfoHint></div><p className="muted info-hint-desktop-text">Gestisci le regole che generano periodicamente gli incassi.</p>
            </div>
            <button className="btn btn-lg btn-primary recurring-income-title-add" type="button"
                    data-income-new data-income-new-type="recurring" aria-label="Nuova entrata ricorrente">
                <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>
            </button>
        </div>
    <LiveSearch name="search" label="Ricerca incasso ricorrente" placeholder="Cliente o descrizione"/>
    {activeFilters.length ? <div className="recurring-active-filters"><div><span className="recurring-active-filters-title">Filtri attivi</span><div className="recurring-active-filter-tags">{activeFilters.map(filter => <span className="badge" key={filter}>{filter}</span>)}</div></div><Link className="btn btn-lg btn-default recurring-active-filters-reset" href="/recurring-incomes"><span className="btn-icon">↺</span> Reset</Link></div> : null}
        <p className="muted">Risultati mostrati: {items.length}</p>
        <form id={formId} action={`/api/recurring-incomes/bulk?returnTo=${returnTo}`} method="post" className="bulk-actions-bar grouped-bulk-actions-bar recurring-bulk-actions-bar confirm-bulk-form" data-bulk-button-group="true">
            <label className="bulk-select-all-inline"><input type="checkbox" className="bulk-select-all" data-bulk-target={formId} aria-label="Seleziona tutte le entrate ricorrenti visibili"/></label>
            <div className="bulk-action-buttons btn-group">
                <details className="bulk-action-menu bulk-action-menu-disabled" data-bulk-menu data-bulk-form={formId}>
                    <summary className="bulk-action-trigger" aria-label="Azioni multiple">
                        <span className="btn-icon" aria-hidden="true">⚙</span><span className="bulk-label">Azioni</span>
                    </summary>
                    <div className="bulk-action-menu-panel">
                        <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="export_csv"
                                formAction="/api/exports/recurring-incomes" formMethod="post" data-confirm-label="Esporta dati">
                            <span className="btn-icon">⇩</span><span>Esporta dati</span>
                        </button>
                        <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="activate" data-confirm-label="Attiva selezionate">ON · Attiva selezionate</button>
                        <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="deactivate" data-confirm-label="Disattiva selezionate">OFF · Disattiva selezionate</button>

                    </div>
                </details>
                <div className="bulk-direct-actions" data-bulk-direct-actions data-bulk-form={formId} data-bulk-multi-edit="true" data-bulk-edit-event="true" data-edit-base="/recurring-incomes/" data-edit-suffix="/edit" data-edit-trigger-attr="data-recurring-income-edit-id" data-return-to={returnTo}>
                    <a href="#" className="bulk-direct-link is-disabled" data-bulk-edit aria-disabled="true"><span className="btn-icon">✎</span><span className="hidden-sm-down">Modifica</span></a>
                    <button type="submit" className="bulk-direct-link" name="bulkAction" value="deactivate" data-bulk-shortcut data-recurring-state-action data-confirm-label="Disattiva" data-floating-label="Disattiva" data-floating-icon="⏻" disabled>
                        <span className="btn-icon icon-small">⏻</span><span className="bulk-label" data-recurring-state-label>Disattiva</span>
                    </button>
                    <SearchExportButton entity="recurring-incomes" returnTo={returnTo} disabled={!items.length}/>
                </div>
            </div>
            <div className="bulk-inner-container">
                <button className="bulk-direct-link bulk-add-link btn btn-lg btn-primary recurring-income-bar-add" type="button" data-bulk-new data-income-new data-income-new-type="recurring" data-floating-label="Incasso ricorrente">
                    <span className="btn-icon btn-icon-add">＋</span><span className="hidden-sm-down">Entrata ricorrente</span>
                </button>
                <RecurringIncomeFiltersDrawer filters={filters}/>
            </div>
        </form>
        {items.length ? <>
            <div className="table-scroll recurring-expenses-desktop-table-scroll">
                <table className="expenses-table compact-recurring-expenses-table">
                    <thead>
                    <tr>
                        <th className="cell-center">
                            <input type="checkbox" className="bulk-select-all" data-bulk-target={formId} aria-label="Seleziona tutte le entrate ricorrenti"/>
                        </th>
                        <th>Stato</th>
                        <th>Cliente</th>
                        <th>Descrizione</th>
                        <th>Canale</th>
                        <th className="cell-right">Importo</th>
                        <th>Cadenza</th>
                        <th>Accredito</th>
                        <th>Periodo fatt.</th>
                        <th>Inizio</th>
                    </tr>
                    </thead>
                    <tbody>{items.map(item => {

                        const cadence = cadenceStyles[item.cadence] ?? {icon: '↻', className: 'tone-neutral'};
                        const billingStyle = billingStyles[item.billingPeriodMode] ?? {
                            icon: 'CAL',
                            className: 'tone-neutral'
                        };
                        const billing = `${billingLabels[item.billingPeriodMode] ?? item.billingPeriodMode}${item.billingMonth ? ` · ${months[item.billingMonth]}` : ''}`;
                        return <tr key={item.id} className="clickable-desktop-row" data-row-href={`/recurring-incomes/${item.id}?returnTo=${returnTo}`} aria-label={`Apri entrata ricorrente ${item.id}`} tabIndex={0}>
                            <td className="cell-center">
                                <input form={formId} type="checkbox" name="ids" value={item.id} data-recurring-active={String(item.isActive)} aria-label={`Seleziona entrata ricorrente ${item.id}`}/>
                            </td>
                            <td><RecurringStateToggle variant="button" kind="income" id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)} returnTo={returnTo}/></td>
                            <td className="recurring-supplier-cell" title={item.customer?.businessName ?? ''}>
                                <span className="recurring-table-supplier-icon">↻</span>{item.customer?.businessName ?? 'Nessun cliente'}
                            </td>
                            <td className="recurring-description-cell" title={item.description}>{item.description}</td>
                            <td>
                                <span className={badgeClass('tone-web')}>{item.salesChannel?.icon ?? '◎'} {item.salesChannel?.name ?? '-'}</span>
                            </td>
                            <td className="cell-right nowrap-cell">
                                <strong className="recurring-table-amount">{euro(item.amount.toString())}</strong></td>
                            <td>
                                <span className={badgeClass(cadence.className)}>{cadence.icon} {cadenceLabels[item.cadence] ?? item.cadence}</span>
                            </td>
                            <td className="nowrap-cell">
                                <span className={badgeClass('tone-waiting')}>📅 {creditLabel(item)}</span></td>
                            <td className="nowrap-cell">
                                <span className={badgeClass(billingStyle.className)}>{billingStyle.icon} {billing}</span>
                            </td>
                            <td className="nowrap-cell">{dateLabel(item.startDate)}</td>
                        </tr>;
                    })}</tbody>
                </table>
            </div>
            <div className="recurring-expenses-mobile-list" aria-label="Lista entrate ricorrenti">
                {mobileSortedItems.map(item => {
                    const billing = `${billingLabels[item.billingPeriodMode] ?? item.billingPeriodMode}${item.billingMonth ? ` · ${months[item.billingMonth]}` : ''}`;
                    const credit = item.isAutomaticCredit ? `${item.paymentMethod?.icon ?? '•'} ${item.paymentMethod?.name ?? 'Automatico'}` : 'Manuale';
                    return <div className="recurring-mobile-item-shell" key={item.id}>
                        <div className="recurring-mobile-select">
                            <input form={formId} type="checkbox" name="ids" value={item.id} data-recurring-active={String(item.isActive)} aria-label={`Seleziona entrata ricorrente ${item.id}`}/>
                        </div>
                        <Link className="recurring-mobile-item-link" href={`/recurring-incomes/${item.id}?returnTo=${returnTo}`}>
                            <RecurringStateCard kind="income" id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)}>
                                <div className="recurring-mobile-top">
                                    <div className="recurring-mobile-main-title">
                                        <RecurringStateBadge kind="income" id={item.id} active={item.isActive} archived={Boolean(item.archivedAt)}/>
                                        <span className="badge tone-insurance">{cadenceLabels[item.cadence] ?? item.cadence}</span>
                                        <span className="badge">{creditLabel(item)}</span>
                                    </div>
                                    <strong className="recurring-mobile-amount">{euro(item.amount.toString())}</strong>
                                </div>
                                <div className="recurring-mobile-top-middle">
                                    <strong>{item.customer?.businessName ?? 'Nessun cliente'}</strong>
                                    <div className="recurring-mobile-right"><strong>{credit}</strong></div>
                                </div>
                                <div className="recurring-mobile-middle">
                                    <div className="recurring-mobile-description">{item.description || 'Entrata ricorrente senza descrizione'}</div>
                                    <div><span className="badge">{item.salesChannel?.icon ?? '◎'} {item.salesChannel?.name ?? 'Senza canale'}</span></div>
                                </div>
                                <div className="recurring-mobile-meta">
                                    <div><span>Periodo fatt.</span><strong>{billing}</strong></div>
                                    <div className="recurring-mobile-meta-right">
                                        <span>{item.endDate ? 'Periodo' : 'Inizio'}</span><strong>{dateLabel(item.startDate)}{item.endDate ? ` – ${dateLabel(item.endDate)}` : ''}</strong>
                                    </div>
                                </div>
                            </RecurringStateCard>
                        </Link>
                    </div>;
                })}
            </div>
        </> : <p className="muted">Nessuna entrata ricorrente configurata.</p>}
    </section>;
}
