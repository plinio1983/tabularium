"use client";

import ReceiptBulkActions from '@/components/ReceiptBulkActions';

import RecordConversionListController from '@/components/RecordConversionListController';
import InfoHint from '@/components/InfoHint';
import MonthGroupedRecords from '@/components/MonthGroupedRecords';
import type {DateSort} from '@/lib/list-month-groups';
import {MobileRecordCloseButton} from './MobileRecordViews';

import Link from 'next/link';
import {useCallback, useState, type MouseEvent, type ReactNode} from 'react';
import CashRegisterReceiptDetailModal from '@/components/CashRegisterReceiptDetailModal';
import BulkSelectionController from '@/components/BulkSelectionController';
import SortableTableController from '@/components/SortableTableController';
import {euro} from '@/lib/money';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';

type Receipt = {
    id: number;
    recurringIncomeId: number | null;
    description: string | null;
    amount: number;
    creditDate: string;
    isFiscal: boolean;
    vatRate: number; mixed?: boolean; vatLabel?: string;
    salesChannelId: number;
    paymentMethodId: number;
    salesChannel: string;
    salesChannelIcon: string | null;
    paymentMethod: string;
    paymentMethodIcon: string | null;
};

function receiptDate(value: string, timeZone: string) {
    const parts = new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone
    }).formatToParts(new Date(value));
    const part = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find(item => item.type === type)?.value.replace('.', '') ?? '';
    const month = part('month');
    return `${part('day')} ${month.charAt(0).toUpperCase()}${month.slice(1)} ${part('hour')}:${part('minute')}`;
}

export default function CashRegisterReceiptList({receipts, filtersTrigger, headerContent, returnTo, monthGrouping = false}: {
    receipts: Receipt[];
    monthGrouping?: boolean;
    filtersTrigger?: ReactNode;
    headerContent?: ReactNode;
    returnTo: string
}) {
    const timeZone = useCompanyTimeZone();
    const dateSort: DateSort = {field: 'creditDate', direction: 'desc', kind: 'date', timeZone};
    const [detailId, setDetailId] = useState<number | null>(null);
    const closeDetail = useCallback(() => setDetailId(null), []);

    function openDetail(event: MouseEvent<HTMLElement>, id: number) {
        if ((event.target as Element).closest('input, button, a, label, select, textarea')) return;
        event.currentTarget.focus({preventScroll: true});
        setDetailId(id);
    }

    function detailTrigger(id: number) {
        return {
            tabIndex: 0,
            'aria-label': `Apri dettaglio scontrino ${id}`,
            'aria-haspopup': 'dialog' as const,
            onClick: (event: MouseEvent<HTMLElement>) => openDetail(event, id),
            onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
                if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return;
                event.preventDefault();
                setDetailId(id);
            }
        };
    }

    const formId = 'cashRegisterReceiptBulkForm';
    return <div className="card record-list-card record-list-grid cash-register-receipt-list-card fixed">
        <div className="list-heading recurring-list-heading mobile-record-list-header">
            <div>
                <div className="info-title-row">
                    <h2>Scontrini</h2>
                    <InfoHint compactOnly title="Azioni sugli scontrini">Per esportare un CSV, seleziona gli scontrini e
                        scegli Esporta CSV dalle azioni. La lista mostra al massimo 1.000 record: restringi il periodo
                        per gli archivi più grandi.</InfoHint>
                </div>
                {/*<p className="muted info-hint-desktop-text">Per esportare un CSV, seleziona gli scontrini e scegli*/}
                {/*    Esporta CSV dalle azioni. La lista mostra al massimo 1.000 record: restringi il periodo per gli*/}
                {/*    archivi più grandi.</p><p className="muted">Risultati mostrati: {receipts.length}</p>*/}
            </div>
            <MobileRecordCloseButton/>
        </div>
        {headerContent}
        {receipts.length >= 1000 ?
            <p className="muted">Mostrati al massimo 1.000 scontrini: restringi il periodo per visualizzare gli altri
                risultati.</p> : null}
        <BulkSelectionController/>
        <SortableTableController/>
        <ReceiptBulkActions receipts={receipts} returnTo={returnTo} filtersTrigger={filtersTrigger}/>

        <div className="table-scroll cash-register-receipt-table-scroll">
            <table className="expenses-table compact-incomes-table cash-register-receipt-table"
                   data-sortable-table data-month-grouping={monthGrouping} data-month-time-zone={timeZone} data-default-sort="date" data-default-sort-dir="desc">
                <thead>
                <tr>
                    <th className="cell-option">
                        <input type="checkbox" className="bulk-select-all" data-bulk-target={formId}
                               aria-label="Seleziona tutti gli scontrini visibili"/>
                    </th>
                    <th data-sort-key="id" className="cell-id" data-sort-type="number">ID</th>
                    <th data-sort-key="date" className="cell-date" data-sort-type="date">Data e ora</th>
                    <th data-sort-key="description" className="cell-description">Descrizione</th>
                    <th data-sort-key="channel" className="cell-channel">Canale vendita</th>
                    <th data-sort-key="amount" data-sort-type="number" className="cell-amount">Importo</th>
                    <th data-sort-key="fiscal" className="cell-fiscal">Fiscalità</th>
                    <th data-sort-key="vat" data-sort-type="number" className="cell-vat">IVA</th>
                    <th data-sort-key="method" className="cell-method">Metodo pagamento</th>
                </tr>
                </thead>
                <tbody>
                {receipts.map(receipt => <tr key={receipt.id} {...detailTrigger(receipt.id)}
                                             data-sort-row
                                             data-sort-id={String(receipt.id)}
                                             data-sort-date={String(new Date(receipt.creditDate).getTime())}
                                             data-sort-description={receipt.description ?? ''}
                                             data-sort-channel={receipt.salesChannel}
                                             data-sort-fiscal={receipt.isFiscal ? '1' : '0'}
                                             data-sort-vat={String(receipt.isFiscal ? receipt.vatRate : 0)}
                                             data-sort-method={receipt.paymentMethod}
                                             data-sort-amount={String(receipt.amount)}>
                    <td className="cell-option">
                        <input form={formId} type="checkbox" name="ids" value={receipt.id}
                               aria-label={`Seleziona scontrino ${receipt.id}`}/>
                    </td>
                    <td className="text-left">#{receipt.id}</td>
                    <td>{receiptDate(receipt.creditDate, timeZone)}</td>
                    <td><span className="cash-register-receipt-description"
                              title={receipt.description || undefined}>{receipt.description || '—'}</span></td>
                    <td>{receipt.salesChannelIcon ?? '•'} {receipt.salesChannel}</td>
                    <td className="cell-amount"><strong className="text-accent">{euro(receipt.amount)}</strong></td>
                    <td className="cell-fiscal">
                        {/*<span className={`badge ${receipt.isFiscal ? 'tone-yes' : 'tone-muted'}`}>*/}
                        <small className={`strong ${receipt.isFiscal ? 'text-ok' : 'text-muted'}`}>
                            {receipt.mixed ? 'Mista' : receipt.isFiscal ? '✓ Fiscale' : '✕ Non fisc'}
                        </small>
                    </td>
                    <td className="cell-vat text-center">{receipt.isFiscal ?
                        <span className="badge tone-neutral">{receipt.vatLabel || `${receipt.vatRate}%`}</span> : '—'}
                    </td>
                    <td>{receipt.paymentMethodIcon ?? '•'} {receipt.paymentMethod}</td>

                </tr>)}
                {!receipts.length ? <tr>
                    <td colSpan={9}>Nessuno scontrino nel periodo selezionato.</td>
                </tr> : null}
                </tbody>
            </table>
        </div>

        <div className="cash-register-receipt-list cash-register-receipt-mobile-list" aria-label="Andamento scontrini">
            <MonthGroupedRecords enabled={monthGrouping} sort={dateSort} records={receipts.map(receipt => ({
                key: receipt.id,
                value: new Date(receipt.creditDate).getTime(),
                content: <article className="cash-register-receipt-row"
                                              key={receipt.id} {...detailTrigger(receipt.id)}>
                <div className="mobile-record-select cash-register-receipt-select">
                    <input form={formId} type="checkbox" name="ids" value={receipt.id}
                           aria-label={`Seleziona scontrino ${receipt.id}`}/>
                </div>
                <div className="cash-register-receipt-content">
                    <div className="cash-register-receipt-date">
                        <div className="cash-register-receipt-identity">
                            <small>#{receipt.id}</small>
                            <span>{receipt.paymentMethodIcon ?? ''} {receipt.paymentMethod}</span>
                        </div>
                        <strong>{receiptDate(receipt.creditDate, timeZone)}</strong>
                    </div>
                    <div className="cash-register-receipt-channel">
                        <span>{receipt.salesChannelIcon ?? ''} {receipt.salesChannel}</span>
                        <small>
                            <span>{receipt.mixed ? 'Mista · ' : receipt.isFiscal ? `✓ Fiscale · ` : '✕ Non fiscale '}</span>
                            <strong>{receipt.isFiscal ? ` IVA ${receipt.vatLabel || `${receipt.vatRate}%`}` : ''}</strong>
                        </small>
                    </div>
                    <div className="cash-register-receipt-mobile-description">
                        <span>{receipt.description || '—'}</span>
                    </div>
                    <strong className="cash-register-receipt-amount">{euro(receipt.amount)}</strong>
                </div>
            </article>
            }))}/>
            {!receipts.length ?
                <div className="record-empty-state">Nessuno scontrino nel periodo selezionato.</div> : null}
        </div>
        <RecordConversionListController kind="incomes" formId={formId} returnHref={returnTo}/>
        {detailId !== null ? <CashRegisterReceiptDetailModal key={detailId} receiptId={detailId} returnTo={returnTo}
                                                             onClose={closeDetail}/> : null}
    </div>;
}
