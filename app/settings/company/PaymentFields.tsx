'use client';

import {useTranslations} from 'next-intl';
import {useId, useRef, useState} from 'react';
import type {ReceivingMethod, MethodOption} from '@/lib/company-receiving-methods';

function Information({row,initial,list,onChange}: {
  row:number; initial:ReceivingMethod | null; list:string; onChange:()=>void
}) {
  const tr = useTranslations('settings');
  const [fields,setFields] = useState(() => (initial?.fields ?? [{label:'',value:''}]).map((field,id) => ({...field,id})));
  const next = useRef(fields.length);
  const add = useRef<HTMLButtonElement>(null);
  return <>
    {fields.map(({label,value,id},index) => {
      const key = row+'-'+id;
      return <div key={id} className="company-method-info">
        <input type="hidden" name={'info-'+row} value={key}/>
        <label>{tr('label')}
          <input name={'infoLabel-'+key} type="text" list={list} placeholder={tr('eGPayee')} maxLength={80}
            defaultValue={label} autoFocus={id >= (initial?.fields.length ?? 1)} required/>
        </label>
        <label>{tr('value')}
          <input name={'infoValue-'+key} type="text" defaultValue={value} maxLength={500} required/>
        </label>
        {fields.length > 1 && <button className="btn btn-lg btn-default" type="button" aria-label={tr('removeField', {number: index+1})}
          onClick={() => {onChange();setFields(fields.filter(item => item.id !== id));add.current?.focus();}}>×</button>}
      </div>;
    })}
    <button className="btn btn-lg btn-default" type="button" ref={add} onClick={() => {
      onChange();
      setFields([...fields,{id:next.current++,label:'',value:''}]);
    }}>{tr('addLabelAndValue')}</button>
  </>;
}

export default function PaymentFields({item,options,onChange}: {
  item:(ReceivingMethod & {position:number}) | null; options:MethodOption[]; onChange:()=>void
}) {
  const tr = useTranslations('settings');
  const list = useId();
  const suggestedLabels = [tr('payee'), tr('bank'), 'IBAN', 'BIC/SWIFT', tr('email'), tr('phone'),
    tr('paymentLink'), tr('paymentReference'), tr('identifier')];
  return <div className="company-payment-fields">
    <input type="hidden" name="position" value={item?.position ?? "new"}/>
    <datalist id={list}>{suggestedLabels.map(label => <option key={label} value={label}/>)}</datalist>
    <p className="company-payment-hint">{options.length ? tr('chooseAPaymentMethodAndAddThe') :
      <>{tr('setUpAnIncomingPaymentMethodIn')} <a href="/settings/payment-credit?section=methods" target="_blank" rel="noopener">{tr('paymentsAndIncomingPayments')}</a>.</>}</p>
    <input type="hidden" name="receiving" value="0"/>
    {options.length > 0 && <div className="company-method-body">
        <label>{tr('incomingPaymentMethod')}
          <select name="paymentMethodId-0" defaultValue={item?.paymentMethodId ?? ''} autoFocus={!item} required>
            <option value="" disabled>{tr('selectMethod')}</option>
            {options.map(method => <option key={method.id} value={method.id}>{method.icon} {method.name}</option>)}
          </select>
        </label>
        <label>{tr('displayNameOptional')}
          <input name="methodName-0" type="text" maxLength={80} defaultValue={item?.name ?? ''} placeholder={tr('eGMainAccount')}/>
        </label>
        <Information row={0} initial={item} list={list} onChange={onChange}/>
        <label>{tr('notesOptional')}
          <textarea rows={2} name="notes-0" defaultValue={item?.notes ?? ''} maxLength={500} placeholder={tr('eGIncludeTheOrderNumberIn')}/>
        </label>
    </div>}
  </div>;
}
