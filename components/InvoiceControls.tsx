"use client";

import {useTranslations} from 'next-intl';
export type InvoiceType = 'electronic' | 'pdf' | 'none';

type InvoiceTypeSwitchProps = {
  value: InvoiceType;
  disabled?: boolean;
  allowNone?: boolean;
  onChange: (value: InvoiceType) => void;
};

export function InvoiceTypeSwitch({value, disabled = false, allowNone = true, onChange}: InvoiceTypeSwitchProps) {
  const tr = useTranslations('records');
  const options: Array<{value: InvoiceType; label: string}> = [
    {value: 'electronic', label: tr('electronic')},
    {value: 'pdf', label: 'PDF'},
    ...(allowNone || value === 'none' ? [{value: 'none' as const, label: tr('notRequired')}] : []),
  ];
  return <div className="trend-mode-toggle report-sliding-toggle expense-invoice-type-toggle" role="group" aria-label={tr('invoice')}>
    {options.map(option => <button key={option.value} type="button"
      className={`trend-mode-button${value === option.value ? ' is-active' : ''}`}
      disabled={disabled || (!allowNone && option.value === 'none')} aria-pressed={value === option.value}
      onClick={() => {
        if (!disabled && value !== option.value && (allowNone || option.value !== 'none')) onChange(option.value);
      }}>{option.label}</button>)}
  </div>;
}

type InvoiceStatusButtonsProps = {
  kind?: 'expense' | 'income';
  includeNotExpected?: boolean;
  notExpectedDisabled?: boolean;
  partialDisabled?: boolean;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

export function InvoiceStatusButtons({kind = 'expense', value, disabled = false, includeNotExpected = false, notExpectedDisabled = false, partialDisabled = false, onChange}: InvoiceStatusButtonsProps) {
  const tr = useTranslations('records');
  const options = kind === 'income' ? [
    {value: 'NON_INVIATA', tone: 'IN_ATTESA', label: tr('notSent')},
    {value: 'PARZIALE', tone: 'PARZIALE', label: tr('partiallyInvoiced')},
    {value: 'EMESSA', tone: 'RICEVUTA', label: tr('issued')},
  ] : [
    ...(includeNotExpected ? [{value: 'NON_PREVISTA', tone: 'NON_PREVISTA', label: tr('notRequired')}] : []),
    {value: 'IN_ATTESA', tone: 'IN_ATTESA', label: tr('pending')},
    {value: 'PARZIALE', tone: 'PARZIALE', label: tr('partiallyInvoiced')},
    {value: 'RICEVUTA', tone: 'RICEVUTA', label: tr('issued')},
  ];
  return <div className="expense-invoice-status-options" role="group" aria-label={tr('invoiceStatus')}>
    {options.map(option => {
      const unavailable = disabled || (partialDisabled && option.value === 'PARZIALE') ||
        (notExpectedDisabled && option.value === 'NON_PREVISTA');
      return <button key={option.value} type="button" className="btn btn-lg expense-invoice-status-button"
        data-status={option.tone} aria-pressed={value === option.value || (kind === 'expense' && value === 'INVIATA_SDI' && option.value === 'RICEVUTA')}
        disabled={unavailable} onClick={() => {if (!unavailable && value !== option.value) onChange(option.value);}}>{option.label}</button>;
    })}
  </div>;
}
