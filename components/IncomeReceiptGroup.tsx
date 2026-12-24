'use client';

import MobileIncomeBadge from '@/components/MobileIncomeBadge';
import {useLayoutEffect, useRef, useState} from 'react';
import ReceiptDisclosureIndicator from '@/components/ReceiptDisclosureIndicator';
import {animateReceiptLayout, captureReceiptLayout, type ReceiptLayout} from '@/lib/receipt-expansion-motion';
import type {IncomeCashRegisterGroup} from '@/lib/income-list';
import {euro, moneyTone} from '@/lib/money';
import {badgeClass, incomeCreditStatusStyles} from '@/lib/income-ui';
import {formatMonthPeriod, formatPeriod} from '@/lib/expense-ui';

export type IncomeReceiptItem = {
  id: number; groupKey: string; recurringIncomeId: number | null; description: string | null;
  amount: number; creditDate: string; isFiscal: boolean; mixed: boolean; vatLabel: string;
  salesChannel: string; salesChannelIcon?: string | null; paymentMethod: string; paymentMethodIcon: string | null;
};

function mobileDateLabel(value: Date | string | null, timeZone: string) {
  return value ? new Intl.DateTimeFormat('it-IT', {day: 'numeric', month: 'short', timeZone}).format(new Date(value)).replace('.', '') : '-';
}
function aggregateVatLabel(group: IncomeCashRegisterGroup) {
  return !group.isFiscal ? '—' : group.mixedFiscal ? 'Mista' : group.vatRates.length === 1 ? `${group.vatRates[0]}%` : 'Mista';
}
export default function IncomeReceiptGroup({group, receipts, mobile = false, hideCustomer = false, timeZone, storageKey}: {
  group: IncomeCashRegisterGroup; receipts: IncomeReceiptItem[]; mobile?: boolean; hideCustomer?: boolean; timeZone: string; storageKey: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const groupRef = useRef<HTMLDivElement>(null);
  const before = useRef<ReceiptLayout | null>(null);
  useLayoutEffect(() => {
    animateReceiptLayout(groupRef.current?.closest('.income-mobile-list') ?? null, before.current);
    before.current = null;
  }, [expanded]);
  useLayoutEffect(() => {
    const restore = () => {
      try {setExpanded(JSON.parse(sessionStorage.getItem(storageKey) || '[]').includes(group.key));} catch {setExpanded(false);}
    };
    restore();
    window.addEventListener('income-receipts:expand', restore);
    return () => window.removeEventListener('income-receipts:expand', restore);
  }, [group.key, storageKey]);
  function toggle() {
    before.current = captureReceiptLayout(groupRef.current?.closest('.income-mobile-list') ?? null);
    let saved = false;
    try {
      const keys = new Set<string>(JSON.parse(sessionStorage.getItem(storageKey) || '[]'));
      if (expanded) keys.delete(group.key); else keys.add(group.key);
      sessionStorage.setItem(storageKey, JSON.stringify([...keys]));
      saved = true;
    } catch { /* Storage is optional for the interaction. */ }
    setExpanded(!expanded);
    if (saved) window.dispatchEvent(new Event('income-receipts:expand'));
  }
  const groupCheck = <input type="checkbox" data-receipt-group-ids={receipts.map(r => r.id).join(',')}
    aria-label={`Seleziona i ${receipts.length} scontrini del gruppo ${group.salesChannel}, ${group.paymentMethod}, ${formatPeriod(group.billingMonth, group.billingYear)}`}/>;
  const check = (receipt: IncomeReceiptItem) => <input type="checkbox" name="ids" form="cashRegisterReceiptBulkForm" value={receipt.id}
    aria-label={`Seleziona scontrino ${receipt.id}`}/>;
  const open = (id: number) => document.dispatchEvent(new CustomEvent('income-receipts:detail', {detail: id}));
  const label = `${expanded ? 'Chiudi' : 'Espandi'} ${group.count} scontrini`;
  const trigger = <button type="button" className="receipt-group-toggle" aria-expanded={expanded} aria-label={label} onClick={toggle}>
    <span className="receipt-group-close-label">{expanded ? 'Chiudi' : 'Espandi'} <span className="receipt-count-badge">{group.count}</span> scontrini</span>
    <ReceiptDisclosureIndicator expanded={expanded}/>
  </button>;
  const credited = incomeCreditStatusStyles.ACCREDITATO;
  const mobileReceipt = (receipt: IncomeReceiptItem) => (
<div key={receipt.id} className="income-mobile-item mobile-record-item receipt-member">
        <div className="mobile-record-select">{check(receipt)}</div>
        <div className="mobile-record-link income-mobile-link" role="button" tabIndex={0} aria-label={`Apri dettaglio scontrino ${receipt.id}`} aria-haspopup="dialog"
          onClick={() => open(receipt.id)} onKeyDown={event => {if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) {event.preventDefault(); open(receipt.id);}}}>
          <div className="mobile-record-main">
            <div className="mobile-record-header">
              <div className="left-side flex-grow">
                <span className={receipt.isFiscal ? 'text-primary strong' : 'text-muted strong'}>{receipt.mixed ? 'Mista' : receipt.isFiscal ? '✓ Fisc' : '✕ Non Fisc'}</span>
                {receipt.isFiscal && <span className="text-muted">&nbsp; • &nbsp;{receipt.vatLabel}</span>}
                <span className="text-muted">&nbsp; • &nbsp;{formatMonthPeriod(group.billingMonth)}</span>
              </div>
              <div className="right-side"><span className="list-payment-icon">{receipt.paymentMethodIcon ?? '  •  '}</span>
                <span className="ml-12 mobile-record-date text-pre">{mobileDateLabel(receipt.creditDate, timeZone)}</span></div>
            </div>
            <div className="mobile-record-title-row">
              <MobileIncomeBadge income="receipt"/>
              <div className="left-side flex-grow receipt-mobile-description-container">
                <span className="receipt-mobile-description receipt-primary-text">{receipt.description?.trim() || `Scontrino #${receipt.id}`}</span>
                <div className="mobile-record-subtitle">{expanded && receipts.length > 1 ?
                  <button type="button" className="receipt-mobile-collapse-description" aria-expanded="true" aria-label={`Chiudi ${group.count} scontrini`}
                    onClick={event => {event.preventDefault(); event.stopPropagation(); toggle();}}>
                    Scontrino #{receipt.id}<ReceiptDisclosureIndicator expanded className="receipt-expansion-indicator"/>
                  </button> : <>Scontrino #{receipt.id}</>}</div>
              </div>
              <div className="right-side"><span className={moneyTone(receipt.amount)}>{euro(receipt.amount)}</span></div>
            </div>
            <div className="mobile-record-title-row income-mobile-status-row">
              <span className="text-secondary strong mobile-record-category">{receipt.salesChannelIcon ?? '•'} {receipt.salesChannel}</span>
              <span className={`${badgeClass(credited.className)} income-badge-compact`}>{credited.icon} {credited.label}</span>
            </div>
          </div>
        </div>
      </div>
  );
  if (mobile && receipts.length === 1) return mobileReceipt(receipts[0]);
  if (mobile) return <div ref={groupRef} className={`income-receipt-group${expanded ? ' is-expanded' : ''}`}>
    <div className={`income-mobile-item mobile-record-item cash-register-aggregate-mobile-item receipt-group-summary${expanded ? ' is-expanded' : ''}`}>
      <div className="mobile-record-select" hidden={expanded}>{groupCheck}</div>
      {expanded ? <div className="mobile-record-link income-mobile-link">{trigger}</div> : (
                        <div className="mobile-record-link income-mobile-link" role="button" tabIndex={0} aria-expanded={expanded} aria-label={`Espandi ${group.count} scontrini`}
                          onClick={toggle} onKeyDown={event => {if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) {event.preventDefault(); toggle();}}}>
                            <div className="mobile-record-main">
                                <div className="mobile-record-header">
                                    <div className="left-side flex-grow">

                                        {group.mixedFiscal ? <span className="text-primary strong">Mista</span> : group.isFiscal ? <span className="text-primary strong">✓ Fisc</span> :
                                            <span className="text-muted strong">✕ Non Fisc</span>}

                                        {group.isFiscal && <span className="text-muted">&nbsp; • &nbsp;{aggregateVatLabel(group)}</span>}

                                        <span
                                            className="text-muted">&nbsp; • &nbsp;{formatMonthPeriod(group.billingMonth)}</span>
                                    </div>
                                    <div className="right-side">
                                        <span className="list-payment-icon">{group.paymentMethodIcon ?? '  •  '}</span>
                                        <strong
                                            className="ml-12 mobile-record-date text-pre">{mobileDateLabel(group.latestCreditDate, timeZone)}</strong>
                                    </div>
                                </div>
                                <div className="mobile-record-title-row">
                                    <MobileIncomeBadge income="receipt"/>
                                    <div className="left-side flex-grow receipt-mobile-description-container">
                                        <div className="receipt-cumulative-heading">
                                            <span className="receipt-mobile-description receipt-primary-text">Scontrini</span>
                                            <span className="receipt-count-with-arrow">
                                                <span className="receipt-count-badge">{group.count}</span>
                                                <ReceiptDisclosureIndicator expanded={false} className="receipt-expansion-indicator"/>
                                            </span>
                                        </div>
                                    </div>
                                    <div className="right-side">
                                        <span className={moneyTone(group.amount)}>{euro(group.amount)}</span>
                                    </div>
                                </div>
                                <div className="mobile-record-title-row income-mobile-status-row">
                                    <span className="text-secondary strong mobile-record-category">{group.salesChannelIcon ?? '•'} {group.salesChannel}</span>
                                    <span className={badgeClass(incomeCreditStatusStyles.ACCREDITATO.className)}>
                                    {incomeCreditStatusStyles.ACCREDITATO.icon} {incomeCreditStatusStyles.ACCREDITATO.label}
                                </span>
                                </div>
                            </div>
                        </div>
      )}
    </div>
    <div hidden={!expanded} className="receipt-group-members">
      {receipts.map(mobileReceipt)}
    </div>
  </div>;
  const date = (value: string | Date | null) => value ? new Date(value).toLocaleString('it-IT', {timeZone, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'}) : '—';
  const fiscal = (receipt: IncomeReceiptItem) => receipt.mixed ? 'Misto' : receipt.isFiscal ? `Fiscale · ${receipt.vatLabel}` : 'Non fiscale';
  return <>
    <tr data-sort-row data-receipt-group={group.key} className={`receipt-group-summary${expanded ? ' is-expanded' : ''}`}
      data-sort-billing-period={group.billingYear * 12 + group.billingMonth} data-sort-order-date={group.latestCreditDate ? new Date(group.latestCreditDate).getTime() : ''}
      data-sort-credit-date={group.latestCreditDate ? new Date(group.latestCreditDate).getTime() : ''}
      data-sort-sales-channel={group.salesChannel} data-sort-customer="Registratore di cassa" data-sort-fiscal={group.isFiscal ? '1' : '0'}
      data-sort-description={`${group.count} scontrini`} data-sort-amount={group.amount} data-sort-credit-status="Accreditato"
      onClick={event => {if (!(event.target as Element).closest('input, label, button')) toggle();}}>
      <td className="cell-option">{groupCheck}</td>
      {expanded ? <td colSpan={hideCustomer ? 9 : 10}>{trigger}</td> : <>
        <td>{formatPeriod(group.billingMonth, group.billingYear)}</td><td>{date(group.latestCreditDate)}</td><td>{group.salesChannel}</td>
        {!hideCustomer && <td>🧾 Registratore di cassa</td>}<td>{group.mixedFiscal ? 'Misti' : group.isFiscal ? 'Fiscali' : 'Non fiscali'}</td>
        <td><strong>{euro(group.amount)}</strong> {group.paymentMethodIcon}</td><td>{trigger}</td><td>Accreditato</td><td>—</td><td>{date(group.latestCreditDate)}</td>
      </>}
    </tr>
    {receipts.map(receipt => <tr key={receipt.id} hidden={!expanded} data-receipt-member={group.key} className="receipt-member" tabIndex={0} aria-label={`Apri dettaglio scontrino ${receipt.id}`} aria-haspopup="dialog"
      onClick={event => {if (!(event.target as Element).closest('input, label, button')) open(receipt.id);}}
      onKeyDown={event => {if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) {event.preventDefault(); open(receipt.id);}}}>
      <td className="cell-option">{check(receipt)}</td><td>{formatPeriod(group.billingMonth, group.billingYear)}</td><td>{date(receipt.creditDate)}</td>
      <td>{receipt.salesChannel}</td>{!hideCustomer && <td>🧾 Scontrino #{receipt.id}</td>}<td>{fiscal(receipt)}</td>
      <td><strong>{euro(receipt.amount)}</strong> {receipt.paymentMethodIcon}</td><td>{receipt.description || '—'}</td><td>Accreditato</td><td>—</td><td>{date(receipt.creditDate)}</td>
    </tr>)}
  </>;
}
