'use client';

import {useTranslations, useLocale} from 'next-intl';
import {useId} from 'react';
import {CurrencyInput} from '@/components/CurrencyInput';
import {partialInvoiceAmount, partialInvoiceError, remainingToInvoice} from '@/lib/expense-invoice';

export default function PartialInvoiceField({total, value, onChange, disabled = false, preserveMissing = false}: {
  total: number; value: string; onChange: (value: string) => void; disabled?: boolean; preserveMissing?: boolean;
}) {
  const tr = useTranslations('records');
  const locale = useLocale();
  const id = useId();
  const amount = partialInvoiceAmount(value, total);
  const remaining = remainingToInvoice(total, amount ?? 0);
  const invalid = amount === null && Number(value.replace(',', '.')) > 0;
  return <div className="full app-form-field partial-invoice-field app-form-wizard-step app-form-wizard-step-5">
    <div className="partial-invoice-heading">
      <label className="app-form-field-label" htmlFor={id}>
        <span className="app-form-field-icon" aria-hidden="true">€</span>{tr('invoiceAmount')}
      </label>
      <span aria-live="polite">{tr('toInvoice')} <strong>{invalid || preserveMissing ? '—' : remaining.toLocaleString(locale, {style: 'currency', currency: 'EUR'})}</strong></span>
    </div>
    <div className="money-input">
      <span>€</span>
      <CurrencyInput id={id} value={value} onValueChange={onChange} required={!preserveMissing} clearable disabled={disabled}
        ref={input => {input?.setCustomValidity(!preserveMissing && amount === null ? partialInvoiceError : '');}}
        aria-describedby={id + '-hint'}/>
    </div>
    {!preserveMissing && <input type="hidden" name="invoicedAmount" value={amount ?? ''}/>}
    <small id={id + '-hint'} className={invalid ? 'text-warning' : 'muted'}>
      {preserveMissing ? tr('amountUnspecifiedYouCanSaveWithoutChanging')
        : invalid ? partialInvoiceError : tr('enterTheTotalAlreadyInvoicedIncludingVat')}
    </small>
  </div>;
}
