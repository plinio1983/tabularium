"use client";

import {useTranslations} from 'next-intl';
import {FormField, MonthField} from '@/components/FormControls';
import {InvoiceTypeSwitch, InvoiceStatusButtons, type InvoiceType} from '@/components/InvoiceControls';

type Props = {
  isFiscal: boolean;
  hasElectronicInvoice: boolean;
  invoiceStatus: string;
  billingPeriod: string;
  partialAmount?: React.ReactNode;
  disabled?: boolean;
  onInvoiceChange: (electronic: boolean, status: string) => void;
  onBillingPeriodChange: (value: string) => void;
};

export default function ExpenseAccountingFields({isFiscal, hasElectronicInvoice, invoiceStatus, billingPeriod, partialAmount, disabled = false, onInvoiceChange, onBillingPeriodChange}: Props) {
  const tr = useTranslations('records');
  const invoiceType: InvoiceType = !isFiscal || invoiceStatus === 'NON_PREVISTA' ? 'none' : hasElectronicInvoice ? 'electronic' : 'pdf';
  const effectiveStatus = invoiceType === 'none' ? 'NON_PREVISTA' : invoiceStatus;
  function selectType(value: InvoiceType) {
    if (disabled || !isFiscal || value === invoiceType) return;
    onInvoiceChange(value === 'electronic', value === 'none' ? 'NON_PREVISTA' : invoiceStatus === 'NON_PREVISTA' ? 'IN_ATTESA' : invoiceStatus);
  }
  return <div className="form-section-grid accounting-fields-grid">
    <FormField className="app-form-wizard-step app-form-wizard-step-5" label={tr('invoice')} icon="▤">
      <InvoiceTypeSwitch value={invoiceType} disabled={disabled || !isFiscal} onChange={selectType}/>
      <input type="hidden" name="hasElectronicInvoice" value={String(invoiceType === 'electronic')}/>
    </FormField>
    <MonthField className="app-form-wizard-step app-form-wizard-step-5" label={tr('accountingPeriod')}
      name="billingPeriod" value={billingPeriod} onChange={onBillingPeriodChange} required/>
    <FormField className="full app-form-wizard-step app-form-wizard-step-5" label={tr('invoiceStatus')} icon="▤">
      <InvoiceStatusButtons value={effectiveStatus} disabled={disabled || invoiceType === 'none'}
        onChange={status => onInvoiceChange(hasElectronicInvoice, status)}/>
      <input type="hidden" name="invoiceStatus" value={effectiveStatus}/>
    </FormField>
    {effectiveStatus === 'PARZIALE' && partialAmount}
  </div>;
}
