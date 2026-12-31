'use client';

import {useTranslations, useLocale} from 'next-intl';
import {useId, useRef} from 'react';
import {CurrencyInput} from '@/components/CurrencyInput';
import {applyCurrencyInputKeyWithState, resetCurrencyInput} from '@/lib/currency-input';
import {partialInvoiceAmount, partialInvoiceError, remainingToInvoice} from '@/lib/expense-invoice';

export default function PartialInvoiceField({total, value, onChange, disabled = false, preserveMissing = false}: {
  total: number; value: string; onChange: (value: string) => void; disabled?: boolean; preserveMissing?: boolean;
}) {
  const tr = useTranslations('records');
  const locale = useLocale();
  const id = useId();
  const keys = useRef<{separatorDigits: 0 | 1 | null}>({separatorDigits: null});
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
        suppressSoftKeyboard aria-describedby={id + '-hint'} onClear={() => resetCurrencyInput(keys.current)}/>
    </div>
    {!preserveMissing && <input type="hidden" name="invoicedAmount" value={amount ?? ''}/>}
    <small id={id + '-hint'} className={invalid ? 'text-warning' : 'muted'}>
      {preserveMissing ? tr('amountUnspecifiedYouCanSaveWithoutChanging')
        : invalid ? partialInvoiceError : tr('enterTheTotalAlreadyInvoicedIncludingVat')}
    </small>
    <div className="app-amount-keypad" aria-label={tr('invoiceAmountKeypad')}>
      {['1','2','3','4','5','6','7','8','9',',','0','backspace'].map(key =>
        <button type="button" key={key} disabled={disabled} aria-label={key === 'backspace' ? tr('deleteLastDigit') : key}
          onMouseDown={event => event.preventDefault()}
          onClick={() => onChange(applyCurrencyInputKeyWithState(value, key, keys.current))}>
          {key === 'backspace' ? '⌫' : key}
        </button>)}
    </div>
  </div>;
}
