import MobileIncomeBadge from '@/components/MobileIncomeBadge';
import {proformaRates} from '@/lib/proforma';
import IncomeSelectAllMenu from '@/components/IncomeSelectAllMenu';
import DesktopReceiptGroup, {DesktopReceiptDescription} from '@/components/DesktopReceiptGroup';
import IncomeReceiptSelectionController from '@/components/IncomeReceiptSelectionController';
import ReceiptBulkActions from '@/components/ReceiptBulkActions';
import type {IncomeReceiptItem} from '@/components/IncomeReceiptGroup';
import SearchExportButton from '@/components/SearchExportButton';
import RecordConversionListController from '@/components/RecordConversionListController';
import {incomeTypeLabel} from '@/lib/record-type-label';
import {canConvertIncome} from '@/lib/record-conversion';
import MonthGroupedRecords from '@/components/MonthGroupedRecords';
import {listDateSort, listDateValue} from '@/lib/list-month-groups';
import Link from 'next/link';
import ClickableDesktopRows from '@/components/ClickableDesktopRows';
import SortableTableController from '@/components/SortableTableController';
import IncomeEditModalController from '@/components/IncomeEditModalController';
import NewIncomePanel from '@/components/NewIncomePanel';
import BulkSelectionController from '@/components/BulkSelectionController';
import BulkEditFieldsModal from '@/components/BulkEditFieldsModal';
import {euro, moneyTone} from '@/lib/money';
import {formatMonthPeriod, formatPeriod, invoiceStatusStyles, vatStyles, yesNoStyles} from '@/lib/expense-ui';
import {badgeClass, fiscalStyles, incomeCreditStatusStyles, incomeInvoiceStatusStyles} from '@/lib/income-ui';
import {receiptListDate, prepareReceiptGroups, type IncomeCashRegisterGroup} from '@/lib/income-list';
import {incomeCreditedAmount, incomeCreditState} from '@/lib/income-status';
import {dueStatusLabel} from '@/lib/due-status-label';
import {DEFAULT_COMPANY_TIME_ZONE} from '@/lib/company-time';
import ExpenseInvoiceAttachmentsLink from '@/components/ExpenseInvoiceAttachmentsLink';
import BulkExpenseAttachmentsModal from '@/components/BulkExpenseAttachmentsModal';
import BulkCopyIncomesModal from '@/components/BulkCopyIncomesModal';
import type {ReactNode} from 'react';

type IncomeItem = {
    proformaNumber?: string | null;
    proforma?: unknown;
    incomeType?: string;
    recurringIncomeId?: number | null;
    id: number;
    billingMonth: number;
    billingYear: number;
    orderDate: Date | null;
    creditDate: Date | null;
    dueDate?: Date | null;
    createdAt?: Date;
    updatedAt?: Date;
    amount: unknown;
    vatRate: unknown;
    description: string | null;
    isFiscal: boolean;
    isCredited: boolean;
    invoiceStatus: string | null;
    salesChannelRef: { code: string; name: string; icon?: string | null };
    customer?: { id: number; businessName: string } | null;
    paymentMethodRef: { name: string; icon?: string | null };
    creditBank: { name: string; icon?: string | null };
    credits?: Array<{ amount: unknown }>;
    attachments?: Array<{ id: number; originalName: string; sizeBytes?: number | null; type: string }>;
};

function invoiceAttachments(income: IncomeItem) {
    return income.attachments?.filter(attachment => attachment.type === 'INVOICE') ?? [];
}

function cashRegisterGroupHref(group: IncomeCashRegisterGroup, mobileList = false) {
    const query = new URLSearchParams({
        incomeType: 'receipts',
        dateQuick: `month_${String(group.billingMonth).padStart(2, '0')}`,
        dateYear: String(group.billingYear),
        paymentMethod: group.paymentMethod,
        salesChannel: group.salesChannel,
        fiscal: group.mixedFiscal ? '' : group.isFiscal ? 'yes' : 'no'
    });
    if (mobileList) query.set('mobileList', '1');
    return `/incomes?${query}`;
}

function aggregateVatLabel(group: IncomeCashRegisterGroup) {
    return !group.isFiscal ? '—' : group.mixedFiscal ? 'Mista' : group.vatRates.length === 1 ? `${group.vatRates[0]}%` : 'Mista';
}

function vatBadgeLabel(value: IncomeCashRegisterGroup) {
    if (!value.isFiscal) return <span className="badge tone-muted">—</span>;
    if (value.mixedFiscal || value.vatRates.length !== 1) return <span className="badge tone-neutral">Mista</span>;
    const rate = value.vatRates[0];
    const style = vatStyles[String(rate)] ?? vatStyles['0'];
    return <span className={badgeClass(style.className)}>{rate}%</span>;
}

function vatBadge(value: unknown) {
    const rate = Number(value);
    const style = vatStyles[String(rate)] ?? vatStyles['0'];
    return <span className={badgeClass(style.className)}>{rate}%</span>;
}

function aggregateVatBadge(group: IncomeCashRegisterGroup) {
    return group.vatRates.length === 1
        ? vatBadge(group.vatRates[0])
        : <span className={badgeClass('tone-neutral')}>Mista</span>;
}

function mobileDateLabel(value?: Date | null) {
    return value ? new Intl.DateTimeFormat('it-IT', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC'
    }).format(value).replace('.', '') : '-';
}

function compactDateTableLabel(value?: Date | null) {
    if (!value) return '-';
    return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        timeZone: 'UTC'
    }).format(value)
        .replaceAll('.', '')
        .replace(/\b([a-zàèéìòù])/gu, character => character.toUpperCase());
}

function dateSortValue(value?: Date | null) {
    return value ? String(new Date(value).getTime()) : '';
}

function creditStatus(income: IncomeItem, timeZone: string) {
    return incomeCreditStatusStyles[incomeCreditState(income, new Date(), timeZone)];
}

function fiscalBadgeLabel(value: IncomeCashRegisterGroup) {
   const style = value ? "text-ok" : "text-muted";
   return <span className={`${style}`}>{value ? '✓ Fisc' : '✕ Nf'}</span>;
}

function fiscalBadge(value: IncomeItem) {
    // const style = value ? "text-ok" : "text-muted";
    // return <span className={`${style}`}>{value ? '✓ Fis' : '✕ Nf'}</span>;

    //const style = value.isFiscal ? fiscalStyles.yes : fiscalStyles.no;
    //return <span className={`${badgeClass(style.className)} income-badge-compact`}>{value.isFiscal ? '✓ Fisc' : '--'}</span>;

    const rate = Number(value.vatRate) || 0;
    const style = vatStyles[String(rate)] ?? vatStyles['0'];
    return <span className={`${badgeClass(style.className)} income-badge-compact`}>{rate ? `${rate}%` : '--'}</span>;
}

function MobileInvoiceBadge(value: boolean, invoiceStatus?: string | null) {
    const style = invoiceStatus ? (invoiceStatusStyles[invoiceStatus] ?? invoiceStatusStyles.NON_INVIATA) : yesNoStyles.yes;
    let label = !value ? 'PDF' : 'Fatt';
    let state = '✕ ';
    if (invoiceStatus === 'NON_INVIATA') {
        state = '⏳ ';
        label = 'Inviare';
    }
    if (invoiceStatus === 'EMESSA') {
        state = '✓ ';
    }
    if (invoiceStatus === 'NON_PREVISTA') {
        state = '✕ ';
        label = 'NP';
    }

    return <span className={badgeClass(style.className)}>{state}{label}</span>;
}

type EntityOption = { id: number; code: string; name: string; icon?: string | null };
type SimpleOption = {
    id: number;
    name: string;
    icon?: string | null;
    isFallback?: boolean | null;
    kind?: string;
    isIncomeDefault?: boolean
};

export default function IncomesList({
                                        incomes,
                                        mobileIncomes: suppliedMobileIncomes,
                                        monthGrouping = false,
                                        mobileSort = '',
                                        cashRegisterGroups = [],
                                        receipts,
                                        individualReceipts = false,
                                        returnTo,
                                        banks,
                                        paymentMethods,
                                        salesChannels,
                                        customers,
                                        initialCustomerId,
                                        initialOpen = false,
                                        timeZone = DEFAULT_COMPANY_TIME_ZONE,
                                        hideCustomer = false,
                                        emptyMessage = 'Nessun incasso trovato.',
                                        filterAction,
                                        searchExport = false
                                    }: {
    incomes: IncomeItem[];
    mobileIncomes?: IncomeItem[];
    monthGrouping?: boolean;
    mobileSort?: string;
    cashRegisterGroups?: IncomeCashRegisterGroup[];
    receipts?: IncomeReceiptItem[];
    individualReceipts?: boolean;
    returnTo: string;
    banks: SimpleOption[];
    paymentMethods: SimpleOption[];
    salesChannels: EntityOption[];
    customers: Array<{
        id: number;
        businessName: string;
        alias?: string | null;
        systemRole?: string | null;
        defaultSalesChannelId?: number | null
    }>;
    initialCustomerId?: number;
    initialOpen?: boolean;
    timeZone?: string;
    hideCustomer?: boolean;
    emptyMessage?: string;
    filterAction?: ReactNode;
    searchExport?: boolean;
}) {
    const dateSort = listDateSort(mobileSort, timeZone);
    const mobileIncomes = suppliedMobileIncomes ?? [...incomes].sort((a, b) => (b.creditDate?.getTime() ?? 0) - (a.creditDate?.getTime() ?? 0) || b.id - a.id);
    const formId = 'incomeBulkForm';
    const mixed = incomes.length > 0 && !!receipts?.length;
    const desktopReceiptGroups = prepareReceiptGroups(cashRegisterGroups, receipts, individualReceipts);
    const selectionFormId = individualReceipts && receipts ? 'cashRegisterReceiptBulkForm' : formId;
    const receiptStorageKey = `income-receipts:${decodeURIComponent(returnTo)}`;

    const incomeActions = (
        <form id={formId} action={`/api/incomes/bulk?returnTo=${returnTo}`} method="post"
              className="bulk-actions-bar grouped-bulk-actions-bar income-bulk-actions-bar confirm-bulk-form"
              data-bulk-button-group="true">
            <label className="bulk-select-all-inline"><input type="checkbox" className="bulk-select-all"
                                                             data-bulk-target={formId}
                                                             aria-label={mixed ? 'Seleziona tutti gli ordini o gli scontrini' : 'Seleziona tutti gli incassi visibili'}/></label>
            <div className="bulk-action-buttons btn-group">
                <details className="bulk-action-menu bulk-action-menu-disabled" data-bulk-menu data-bulk-form={formId}>
                    <summary className="bulk-action-trigger" aria-label="Azioni multiple">
                        <span className="btn-icon" aria-hidden="true">⚙</span><span className="bulk-label">Azioni</span>
                    </summary>
                    <div className="bulk-action-menu-panel">
                        <button type="button" className="btn btn-lg btn-option" data-bulk-convert="incomes"
                                data-bulk-form={formId}
                                data-convert-eligible-ids={incomes.filter(item => canConvertIncome({
                                    proformaNumber: item.proformaNumber, incomeType: item.incomeType ?? 'STANDARD',
                                    recurringIncomeId: item.recurringIncomeId ?? null
                                })).map(item => item.id).join(',')}
                                data-return-to={returnTo} disabled title="Seleziona un solo record convertibile">
                            <span className="btn-icon">⇄</span><span>Converti tipo</span>
                        </button>
                        <button type="button" className="btn btn-lg btn-option"
                                data-bulk-action-proxy="[data-bulk-copy]" disabled><span
                            className="btn-icon">⧉</span><span>Copia</span></button>
                        <button type="button" className="btn btn-lg btn-option"
                                data-bulk-action-proxy="[data-bulk-add-credit]" disabled><span
                            className="btn-icon">€</span><span>Inserisci accredito</span></button>
                        <button className="btn btn-lg btn-option" type="submit" name="bulkAction" value="export_csv"
                                formAction="/api/exports/incomes" formMethod="post" data-confirm-label="Esporta dati">
                            <span className="btn-icon">⇩</span><span className="hidden-sm-down">Esporta dati</span>
                        </button>
                        <button className="btn btn-lg btn-option" type="submit" name="bulkAction"
                                value="invoice_emitted" data-invoice-eligible-ids={incomes.filter(income => income.isFiscal && (income.incomeType ?? "STANDARD") === "STANDARD").map(income => income.id).join(",")}>
                            <span className="btn-icon">✓</span><span className="hidden-sm-down">Fattura emessa</span>
                        </button>

                        <BulkExpenseAttachmentsModal formId={formId} endpoint="/api/incomes/attachments/archive"
                                                     subject="incassi"/>
                        <button className="btn btn-lg btn-option danger-menu-item" type="submit"
                                name="bulkAction" value="delete" data-confirm-label="Rimuovi selezionati">
                            <span className="btn-icon">🗑</span><span
                            className="hidden-sm-down">Rimuovi selezionati</span>
                        </button>
                    </div>
                </details>
                <div className="bulk-direct-actions" data-bulk-direct-actions data-bulk-form={formId}
                     data-bulk-multi-edit="true" data-edit-base="/incomes/" data-copy-base="/incomes/new?copyId="
                     data-edit-trigger-attr="data-income-edit-id" data-copy-trigger-attr="data-income-copy-id"
                     data-return-to={returnTo}>
                    <a href="#" className="bulk-direct-link is-disabled" data-bulk-edit aria-disabled="true"><span
                        className="btn-icon">✎</span><span className="hidden-sm-down">Modifica</span></a>
                    <button type="button" className="bulk-direct-link is-disabled hidden-sp-down" data-bulk-add-credit
                            aria-disabled="true" disabled>
                        <span className="btn-icon" aria-hidden="true">€</span><span className="hidden-sm-down">Inserisci accredito</span>
                    </button>
                    <button type="button" className="bulk-direct-link is-disabled hidden-xs-down" data-bulk-copy
                            aria-disabled="true" disabled hidden={searchExport}><span className="btn-icon">⧉</span><span
                        className="hidden-sm-down">Copia</span></button>
                    {searchExport && <SearchExportButton entity="incomes" returnTo={returnTo} disabled={incomes.length === 0 && cashRegisterGroups.length === 0}/>}
                </div>
            </div>
            <div className="bulk-inner-container">
                <button className="bulk-direct-link bulk-add-link  btn btn-lg btn-primary" type="button" data-bulk-new
                        data-income-new data-floating-label="Incasso">
                    <span className="btn-icon btn-icon-add">＋</span><span className="hidden-sm-down">Incasso</span>
                </button>
                {filterAction}
            </div>
        </form>
    );

    return <div className="incomes-list-shared">
        <BulkSelectionController/>
        {mixed && <IncomeSelectAllMenu key={returnTo} orders={incomes.length} receipts={receipts.length}/>}
        {receipts && <>
            <IncomeReceiptSelectionController returnTo={decodeURIComponent(returnTo)} receiptsOnly={individualReceipts}/>
            <RecordConversionListController kind="incomes" formId="cashRegisterReceiptBulkForm" returnHref={decodeURIComponent(returnTo)}/>
        </>}
        <ClickableDesktopRows/>
        <SortableTableController/>
        <NewIncomePanel initialOpen={initialOpen} showToolbar={false} banks={banks} paymentMethods={paymentMethods}
                        salesChannels={salesChannels} customers={customers} initialCustomerId={initialCustomerId}/>
        <RecordConversionListController kind="incomes" formId={formId} returnHref={decodeURIComponent(returnTo)}/>
        <IncomeEditModalController formId={formId} returnTo={decodeURIComponent(returnTo)} banks={banks} paymentMethods={paymentMethods}
                                   salesChannels={salesChannels} customers={customers}/>
        <BulkCopyIncomesModal formId={formId} action={`/api/incomes/bulk?returnTo=${returnTo}`}/>
        <BulkEditFieldsModal
            formId={formId}
            subject="incassi"
            action={`/api/incomes/bulk?returnTo=${returnTo}`}
            customers={customers}
            salesChannels={salesChannels}
            editableIds={incomes.map(income => income.id)}
        />
        {receipts ? <div className="income-action-bar-slot">
            <ReceiptBulkActions receipts={receipts} returnTo={decodeURIComponent(returnTo)} incomeSearch filtersTrigger={filterAction}/>
            {incomeActions}
        </div> : incomeActions}

        <div className="income-mobile-list mobile-record-list" aria-label="Lista incassi mobile">
            <MonthGroupedRecords enabled={monthGrouping} sort={dateSort} records={[...cashRegisterGroups.map(group => {
                const listDate = receiptListDate(group.latestCreditDate, timeZone);
                const fiscalStyle = group.isFiscal ? fiscalStyles.yes : fiscalStyles.no;
                const vatStyle = vatStyles[String(Number(group.vatRates))] ?? vatStyles['0'];
                return {
                    key: `cash-${group.key}`,
                    value: listDateValue({
                        ...group,
                        creditDate: listDate,
                        orderDate: listDate
                    }, dateSort),
                    content: <div className="income-mobile-item mobile-record-item cash-register-aggregate-mobile-item"
                                  key={`mobile-cash-${group.key}`}>
                        <div className="mobile-record-select">
                            <input type="checkbox" disabled
                                   aria-label="I cumulativi degli scontrini non sono selezionabili"/>
                        </div>
                        <Link className="mobile-record-link income-mobile-link" href={cashRegisterGroupHref(group, true)}>
                            <div className="mobile-record-main">
                                <div className="mobile-record-header">
                                    <div className="left-side flex-grow">
                                        {/*<span className={`${badgeClass(fiscalStyle.className)} income-badge-compact`}>{group.isFiscal ? '✓ Fis' : '✕ Nf'}</span>*/}
                                        {group.mixedFiscal ? <span className="text-primary strong">Mista</span> : group.isFiscal ? <span className="text-primary strong">✓ Fisc</span> :
                                            <span className="text-muted strong">✕ Non Fisc</span>}
                                        {/*<span className={badgeClass(vatStyle.className)}>• &nbsp;{aggregateVatLabel(group)}</span>*/}
                                        <span className="text-muted">&nbsp; • &nbsp;{aggregateVatLabel(group)}</span>
                                        {/*<span className="text-muted">&nbsp; • &nbsp;{formatPeriod(group.billingMonth, group.billingYear)}</span>*/}
                                        <span
                                            className="text-muted">&nbsp; • &nbsp;{formatMonthPeriod(group.billingMonth)}</span>
                                    </div>
                                    <div className="right-side">
                                        <span className="list-payment-icon">{group.paymentMethodIcon ?? '  •  '}</span>
                                        <strong
                                            className="ml-12 mobile-record-date text-pre">{mobileDateLabel(listDate)}</strong>
                                    </div>
                                </div>
                                <div className="mobile-record-title-row">
                                    <MobileIncomeBadge income="receipt"/>
                                    <div className="left-side flex-grow pl-6">
                                        <span className="text-secondary strong mobile-record-category">{group.salesChannelIcon ?? ''} {group.salesChannel}</span>
                                        <div
                                            className="mobile-record-subtitle">{group.count} {group.count === 1 ? 'scontrino' : 'scontrini'}</div>
                                    </div>
                                    <div className="right-side">
                                        <span className={moneyTone(group.amount)}>{euro(group.amount)}</span>
                                    </div>
                                </div>
                                <div className="mobile-record-title-row income-mobile-status-row">
                                    <span className={badgeClass(incomeCreditStatusStyles.ACCREDITATO.className)}>
                                    {incomeCreditStatusStyles.ACCREDITATO.icon} {incomeCreditStatusStyles.ACCREDITATO.label}
                                </span>
                                </div>
                            </div>
                        </Link>
                    </div>
                };
            }), ...mobileIncomes.map(income => {
                const paymentMethod = income.paymentMethodRef.name;
                const invoiceStyle = incomeInvoiceStatusStyles[income.invoiceStatus || 'NONE'] ?? incomeInvoiceStatusStyles.NONE;
                const status = creditStatus(income, timeZone);
                const creditState = incomeCreditState(income, new Date(), timeZone);
                const creditedAmount = incomeCreditedAmount(income);
                const statusLabel = dueStatusLabel({
                    dueDate: income.dueDate,
                    isComplete: creditState === 'ACCREDITATO',
                    isPartial: creditState !== 'ACCREDITATO' && creditedAmount > 0.005,
                    completeLabel: incomeCreditStatusStyles.ACCREDITATO.label,
                    pendingFallback: status.label,
                    timeZone
                });
                const vatStyle = vatStyles[String(Number(income.vatRate))] ?? vatStyles['0'];
                const amount = Number(income.amount);
                const recordClass = ['income-mobile-item', 'mobile-record-item', status === incomeCreditStatusStyles.SCADUTO ? 'mobile-record-item-overdue' : !income.isCredited || income.invoiceStatus === 'NON_INVIATA' || income.invoiceStatus === 'PARZIALE' ? 'income-row-warning' : ''].filter(Boolean).join(' ');
                return {
                    key: income.id,
                    value: listDateValue({...income, orderDate: income.orderDate ?? income.creditDate}, dateSort),
                    content: <div className={recordClass} key={`mobile-income-${income.id}`}>
                        <div className="mobile-record-select">
                            <input form={formId} type="checkbox" name="ids" value={income.id}
                                   data-credit-complete={creditState === 'ACCREDITATO' ? "true" : "false"}
                                   aria-label={`Seleziona incasso ${income.id}`}/>
                        </div>
                        <Link className="mobile-record-link income-mobile-link"
                              href={`/incomes/${income.id}?returnTo=${returnTo}`}>
                            <div className="mobile-record-main">
                                <div className="mobile-record-header">
                                    <div className="left-side flex-grow">
                                        {income.isFiscal ? <span className='text-primary strong'>✓ Fis</span> :
                                            <span className='text-muted strong'>✕ Nf</span>}
                                        {/*{fiscalBadge(income.isFiscal)}*/}
                                        <span className="text-muted">
                                        {/*<span className={badgeClass(vatStyle.className)}>• &nbsp;{Number(income.vatRate)}%</span>*/}
                                            <span
                                                className="text-mmuted">&nbsp; • &nbsp;{income.proforma ? proformaRates(income.proforma).join("% / ") : Number(income.vatRate)}%</span>
                                    </span>
                                        <small
                                            className="text-pre text-muted hidden-xs-up">&nbsp; • &nbsp;{formatMonthPeriod(income.billingMonth)}</small>
                                        <small
                                            className="text-pre text-muted hidden-xs-down">&nbsp; • &nbsp;{formatPeriod(income.billingMonth, income.billingYear)}</small>

                                        {income.isFiscal ?
                                            <span className="expense-invoice-indicator">
                                            &nbsp;
                                                <span
                                                    className="expense-invoice-indicator">{MobileInvoiceBadge(true, income.invoiceStatus)}</span>
                                                {/*<span title={invoiceStyle.label} className={`${badgeClass(invoiceStyle.className)} income-badge-compact`}>{invoiceStyle.icon} {invoiceStyle.label}</span>*/}
                                                <ExpenseInvoiceAttachmentsLink attachments={invoiceAttachments(income)}
                                                                               endpointBase="/api/income-attachments"/>
                                        </span> : ''}
                                    </div>

                                    <div className="right-side">
                                        <span
                                            className="list-payment-icon">{income.paymentMethodRef?.icon ?? '  •  '}</span>
                                        <span
                                            className="ml-12 mobile-record-date text-pre">{mobileDateLabel(income.orderDate)}</span>
                                    </div>

                                </div>
                                <div className="mobile-record-title-row">
                                    <MobileIncomeBadge income={income}/>
                                    <div className="left-side flex-grow pl-6">
                                        <span>{hideCustomer ? (income.description || 'Incasso senza descrizione') : income.customer?.businessName}</span>
                                        {!hideCustomer ?
                                            <div
                                                className="mobile-record-subtitle flex-grow">{income.description ? `${income.description}` : ''}</div> : null}
                                    </div>
                                    <div className="right-side">
                                        <span className={moneyTone(amount)}>{euro(amount)}</span>
                                    </div>
                                </div>
                                <div className="mobile-record-title-row income-mobile-status-row">
                                    <span
                                        className="text-secondary strong mobile-record-category">{income.salesChannelRef.icon ?? '•'} {income.salesChannelRef.name}</span>
                                    <span title={statusLabel}
                                          className={`${badgeClass(status.className)} income-badge-compact`}>{status.icon} {statusLabel}</span>
                                </div>
                            </div>
                        </Link>
                    </div>
                };
            })]}/>
            {!incomes.length && !cashRegisterGroups.length ?
                <div className="record-empty-state">{emptyMessage}</div> : null}
        </div>

        <div className="table-scroll incomes-table-scroll">
            <table className="expenses-table incomes-table compact-incomes-table" data-sortable-table
                   data-month-grouping={monthGrouping} data-default-sort="credit-date" data-default-sort-dir="desc">
                <thead>
                <tr>
                    <th className="cell-option">
                        <input type="checkbox" data-income-list-header className="bulk-select-all" data-bulk-target={selectionFormId}
                               aria-label={individualReceipts ? "Seleziona tutti gli scontrini" : "Seleziona tutti gli incassi"}/>
                    </th>
                    <th data-sort-key="billing-period" data-sort-type="number" className="cell-billing-period">Periodo
                        fatt.
                    </th>
                    <th data-sort-key="order-date" data-sort-type="date" className="cell-order-date">Data ordine
                    </th>
                    <th data-sort-key="sales-channel" className="cell-category">Canale vendita</th>
                    {!hideCustomer ? <th data-sort-key="customer" className="cell-supplier">Cliente</th> : null}
                    <th data-sort-key="fiscal" className="cell-fiscal">Fisc</th>
                    <th data-sort-key="amount" data-sort-type="number" className="cell-amount">Importo</th>
                    <th data-sort-key="description" className="cell-description">Descrizione</th>
                    {/*<th data-sort-key="vat" data-sort-type="number" className="cell-vat">IVA</th>*/}
                    <th data-sort-key="credit-status" className="cell-credit-state">Accr.</th>
                    <th data-sort-key="invoice-status" className="cell-invoice-state">Stato fatt.</th>
                    <th data-sort-key="credit-date" data-sort-type="date" className="cell-order-date">Data accr.</th>
                </tr>
                </thead>
                <tbody>
                {desktopReceiptGroups.map(({group, members: groupReceipts}) => {
                    const credited = incomeCreditStatusStyles.ACCREDITATO;
                    const listDate = receiptListDate(group.latestCreditDate, timeZone);
                    const summary = <tr className="clickable-desktop-row cash-register-aggregate-table-row"
                               data-row-href={cashRegisterGroupHref(group)}
                               data-sort-row
                               data-sort-billing-period={String(group.billingYear * 12 + group.billingMonth)}
                               data-sort-order-date={dateSortValue(listDate)}
                               data-sort-credit-date={dateSortValue(listDate)}
                               data-sort-sales-channel={group.salesChannel}
                               data-sort-customer="Registratore di cassa"
                               data-sort-fiscal={group.isFiscal ? '1' : '0'}
                               data-sort-description={`${group.count} scontrini`}
                               data-sort-amount={String(group.amount)}
                               data-sort-vat={aggregateVatLabel(group)}
                               data-sort-credit-status={credited.label}
                               data-sort-invoice-status=""
                               tabIndex={0}
                               key={`cash-${group.key}`}>
                        <td className="cell-option">
                            <input type="checkbox" disabled={!groupReceipts?.length}
                                   data-receipt-group-ids={groupReceipts?.map(receipt => receipt.id).join(',')}
                                   aria-label={groupReceipts?.length ? `Seleziona i ${group.count} scontrini del gruppo` : 'I cumulativi degli scontrini non sono selezionabili'}/>
                        </td>
                        <td className="cell-billing-period">{formatPeriod(group.billingMonth, group.billingYear)}</td>
                        <td className="cell-order-date">{compactDateTableLabel(listDate)}</td>
                        <td className="cell-category"><span className="text-secondary strong">{group.salesChannelIcon ?? '  •  '} {group.salesChannel}</span></td>
                        {!hideCustomer ? <td className="cell-supplier">Registratore di cassa</td> : null}
                        {/*<td>{fiscalBadgeLabel(group)}</td>*/}
                        <td className="cell-fiscal">{vatBadgeLabel(group)}</td>
                        <td className="cell-amount"><strong className={moneyTone(group.amount)}>{euro(group.amount)}</strong>
                            <span className="income-table-payment-icon" title={group.paymentMethod}
                                  aria-label={`Metodo di pagamento: ${group.paymentMethod}`}>{group.paymentMethodIcon ?? '•'}</span>
                        </td>
                        <td className="cell-description">{groupReceipts?.length ? <DesktopReceiptDescription><span className="receipt-count-badge">{group.count}</span> <span className="receipt-disclosure-text">{group.count === 1 ? 'scontrino' : 'scontrini'}</span></DesktopReceiptDescription> : <><span className="receipt-count-badge">{group.count}</span> {group.count === 1 ? 'scontrino' : 'scontrini'}</>}</td>
                        {/*<td>{aggregateVatBadge(group)}</td>*/}
                        <td className="cell-credit-state">
                            <span className={badgeClass(credited.className)}>{credited.icon} {credited.label}</span>
                        </td>
                        <td className="cell-invoice-state"><span className="badge badge-color tone-muted">✕</span></td>
                        <td className="cell-order-date">{compactDateTableLabel(listDate)}</td>
                    </tr>;
                    if (!groupReceipts?.length) return summary;
                    const receiptRows = groupReceipts.map(receipt => {
                        const receiptDate = receiptListDate(new Date(receipt.creditDate), timeZone);
                        return <tr key={receipt.id} className="clickable-desktop-row"
                            data-sort-row={groupReceipts.length === 1 ? true : undefined}
                            data-sort-billing-period={String(group.billingYear * 12 + group.billingMonth)}
                            data-sort-order-date={dateSortValue(receiptDate)}
                            data-sort-credit-date={dateSortValue(receiptDate)}
                            data-sort-sales-channel={receipt.salesChannel}
                            data-sort-customer="Registratore di cassa"
                            data-sort-fiscal={receipt.isFiscal ? '1' : '0'}
                            data-sort-description={receipt.description || `Scontrino #${receipt.id}`}
                            data-sort-amount={String(receipt.amount)}
                            data-sort-vat={receipt.vatLabel}
                            data-sort-credit-status={credited.label}
                            data-sort-invoice-status=""
                            data-income-receipt-id={receipt.id} tabIndex={0} aria-haspopup="dialog" aria-label={`Apri dettaglio scontrino ${receipt.id}`}>
                            <td className="cell-option"><input type="checkbox" name="ids" form="cashRegisterReceiptBulkForm" value={receipt.id} aria-label={`Seleziona scontrino ${receipt.id}`}/></td>
                            <td className="cell-billing-period">{formatPeriod(group.billingMonth, group.billingYear)}</td>
                            <td className="cell-order-date">{compactDateTableLabel(receiptDate)}</td>
                            <td className="cell-category"><span className="text-secondary strong">{receipt.salesChannelIcon ?? '  •  '} {receipt.salesChannel}</span></td>
                            {!hideCustomer && <td className="cell-supplier">Registratore di cassa</td>}
                            <td className="cell-fiscal">{vatBadgeLabel({...group, isFiscal: receipt.isFiscal, mixedFiscal: receipt.mixed, vatRates: receipt.vatLabel.split(' / ').map(rate => Number(rate.replace('%', '')))})}</td>
                            <td className="cell-amount"><strong className={moneyTone(receipt.amount)}>{euro(receipt.amount)}</strong>
                                <span className="income-table-payment-icon" title={receipt.paymentMethod} aria-label={`Metodo di pagamento: ${receipt.paymentMethod}`}>{receipt.paymentMethodIcon ?? '•'}</span></td>
                            <td className="cell-description">{groupReceipts.length > 1 ? <DesktopReceiptDescription>{receipt.description?.trim() || `Scontrino #${receipt.id}`}</DesktopReceiptDescription> : receipt.description?.trim() || `Scontrino #${receipt.id}`}</td>
                            <td className="cell-credit-state"><span className={badgeClass(credited.className)}>{credited.icon} {credited.label}</span></td>
                            <td className="cell-invoice-state"><span className="badge badge-color tone-muted">✕</span></td>
                            <td className="cell-order-date">{compactDateTableLabel(receiptDate)}</td>
                        </tr>;
                    });
                    if (groupReceipts.length === 1) return receiptRows[0];
                    return <DesktopReceiptGroup key={group.key} groupKey={group.key} storageKey={receiptStorageKey} summary={summary}>
                        {receiptRows}
                    </DesktopReceiptGroup>;
                })}
                {incomes.map(income => {
                    const status = creditStatus(income, timeZone);
                    const creditState = incomeCreditState(income, new Date(), timeZone);
                    const creditedAmount = incomeCreditedAmount(income);
                    const statusLabel = dueStatusLabel({
                        dueDate: income.dueDate,
                        isComplete: creditState === 'ACCREDITATO',
                        isPartial: creditState !== 'ACCREDITATO' && creditedAmount > 0.005,
                        completeLabel: incomeCreditStatusStyles.ACCREDITATO.label,
                        pendingFallback: status.label,
                        timeZone
                    });
                    const invoice = incomeInvoiceStatusStyles[income.invoiceStatus || 'NONE'] ?? incomeInvoiceStatusStyles.NONE;
                    const rowClass = ['clickable-desktop-row', status === incomeCreditStatusStyles.SCADUTO ? 'income-row-overdue' : !income.isCredited || income.invoiceStatus === 'NON_INVIATA' || income.invoiceStatus === 'PARZIALE' ? 'income-row-warning' : ''].filter(Boolean).join(' ');
                    return <tr className={rowClass} data-row-href={`/incomes/${income.id}?returnTo=${returnTo}`}
                               data-sort-row
                               data-sort-billing-period={String(income.billingYear * 12 + income.billingMonth)}
                               data-sort-order-date={dateSortValue(income.orderDate ?? income.creditDate)}
                               data-sort-credit-date={dateSortValue(income.creditDate)}
                               data-sort-sales-channel={income.salesChannelRef.name}
                               data-sort-customer={income.customer?.businessName ?? ''}
                               data-sort-fiscal={income.isFiscal ? '1' : '0'}
                               data-sort-description={income.description ?? ''}
                               data-sort-amount={String(Number(income.amount))}
                               data-sort-vat={String(Number(income.vatRate))}
                               data-sort-credit-status={statusLabel} data-sort-invoice-status={invoice.label}
                               tabIndex={0} key={income.id}>
                        <td className="cell-option">
                            <input form={formId} type="checkbox" name="ids" value={income.id}
                                   data-credit-complete={creditState === 'ACCREDITATO' ? "true" : "false"}
                                   aria-label={`Seleziona incasso ${income.id}`}/>
                        </td>
                        <td className="cell-billing-period">{formatPeriod(income.billingMonth, income.billingYear)}</td>
                        <td className="cell-order-date">{compactDateTableLabel(income.orderDate ?? income.creditDate)}</td>
                        <td className="cell-category"><span className="text-secondary strong">{income.salesChannelRef.icon ?? '  •  '} {income.salesChannelRef.name}</span></td>
                        {!hideCustomer ? <td className="cell-supplier">{income.customer ?
                            <Link className="supplier-table-link"
                                href={`/clients/${income.customer.id}?returnTo=${returnTo}`}>{income.customer.businessName}</Link> : '-'}</td> : null}
                        {/*<td>{fiscalBadge(income)}</td>*/}
                        <td className="cell-fiscal">{income.proforma ? proformaRates(income.proforma).join("% / ") + "%" : vatBadge(income.vatRate)}</td>
                        <td className="cell-amount">
                            <strong className={moneyTone(Number(income.amount))}>{euro(Number(income.amount))}</strong>
                            <span className="income-table-payment-icon" title={income.paymentMethodRef.name}
                                  aria-label={`Metodo di pagamento: ${income.paymentMethodRef.name}`}>{income.paymentMethodRef.icon ?? '•'}</span>
                        </td>
                        <td className="cell-description">{income.recurringIncomeId ? <span
                            className="badge color-badge recurring-expense-badge">{incomeTypeLabel(income)}</span> : null} {income.proformaNumber && <span className="badge">Proforma {income.proformaNumber}</span>} {income.description ?? '-'}</td>
                        <td className="cell-credit-state">
                            {/*{ creditState === 'ACCREDITATO' ? <small className="text-ok strong">{status.icon} {statusLabel}</small> : <span className={badgeClass(status.className)}>{status.icon} {statusLabel}</span>}*/}
                            <span className={badgeClass(status.className)}>{status.icon} {statusLabel}</span>
                        </td>
                        <td className="cell-invoice-state">{income.isFiscal ?
                            <span className="expense-invoice-indicator"><span
                                className={badgeClass(invoice.className)}>{invoice.icon} {invoice.label}</span><ExpenseInvoiceAttachmentsLink
                                attachments={invoiceAttachments(income)}
                                endpointBase="/api/income-attachments"/></span> :
                            <span className="badge tone-muted">✕</span>}
                        </td>
                        <td className="cell-order-date">{compactDateTableLabel(income.creditDate)}</td>
                    </tr>;
                })}
                {!incomes.length && !cashRegisterGroups.length ? <tr>
                    <td colSpan={hideCustomer ? 11 : 12}>{emptyMessage}</td>
                </tr> : null}</tbody>
            </table>
        </div>
    </div>;
}
