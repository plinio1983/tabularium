'use client';

import {useTranslations} from 'next-intl';
import {useId} from 'react';
import {methodTitle, type ReceivingMethod} from '@/lib/company-receiving-methods';

export type PaymentChoice = Pick<ReceivingMethod,'method'|'name'|'fields'|'notes'> & {hint?:string};

export default function PaymentChoices({methods,selected,onChange,multiple=false}: {
  methods:PaymentChoice[]; selected:number[]; onChange:(values:number[])=>void; multiple?:boolean
}) {
  const tr = useTranslations('records');
  const name = useId();
  return <fieldset className="payment-choices">
    <legend>{multiple ? tr('includePaymentDetails') : tr('chooseAPaymentMethod')}</legend>
    {methods.map((method,i) => {
      const active = selected.includes(i);
      const field = method.fields.find(f => /^(iban|e-?mail|link di pagamento)/i.test(f.label)) ?? method.fields[0];
      const bank = method.fields.some(f => /^iban$/i.test(f.label));
      return <label key={i} className="payment-option">
        <span className="payment-symbol" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            {bank ? <path d="M2 9l10-6 10 6H2zm3 3v6m5-6v6m4-6v6m5-6v6M2 21h20"/> :
              <><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h3"/></>}
          </svg>
        </span>
        <span className="payment-description">
          <strong>{methodTitle(method)}</strong>
          <small>{/^iban$/i.test(field.label) ? field.value.replace(/(.{4})(?=.)/g,'$1 ') : field.value}</small>
          {method.hint && <small className="payment-hint">{method.hint}</small>}
        </span>
        {multiple ? <span className="switch-toggle-field switch-clean switch-inline payment-toggle">
          <span className="switch">
            <input type="checkbox" role="switch" checked={active}
              onChange={() => onChange(active ? selected.filter(n => n !== i) : [...selected,i])}/>
            <span className="slider" aria-hidden="true"/>
          </span>
        </span> : <input type="radio" name={name} checked={active} onChange={() => onChange([i])}/>}
        {!multiple && active && (method.fields.length > 1 || method.notes) && <span className="payment-details">
          {method.fields.filter(f => f !== field).map((f,j) => <small key={j}>{f.label}: {f.value}</small>)}
          {method.notes && <small>{method.notes}</small>}
        </span>}
      </label>;
    })}
  </fieldset>;
}
