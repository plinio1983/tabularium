'use client';

import {useTranslations} from 'next-intl';
import {useId, useState} from 'react';
import {FormField, SelectField} from '@/components/FormControls';
import PaymentCreditModal, {SettingsSection, type Action} from './PaymentCreditModal';

export type BankOption = {id:number; name:string; icon:string|null; isPrimary?:boolean};
export type Entry = {
  id:number; name:string; icon:string|null; kind?:string;
  primary?:boolean; iban?:string|null; canBePrimary?:boolean;
  isExpenseDefault?:boolean; isIncomeDefault?:boolean;
  cashRegister?:{enabled:boolean; defaultBankId:number|null; primary:boolean; cash:boolean};
};
export type FormOptions = {configure?:boolean; iconOptions:readonly string[]; banks?:BankOption[]};

function Toggle({name,label,checked,onChange}: {
  name:string; label:string; checked:boolean; onChange:(value:boolean)=>void
}) {
  return <label className="switch-toggle-field switch-inline wide payment-settings-switch">
    <span>{label}</span>
    <span className="switch">
      <input type="checkbox" role="switch" name={name} checked={checked} onChange={event=>onChange(event.target.checked)}/>
      <span className="slider" aria-hidden="true"/>
    </span>
  </label>;
}

export default function PaymentCreditForm({configure=true,type,entry,iconOptions,banks=[],action,onClose}: FormOptions & {
  type:'bank'|'method'; entry?:Entry; action:Action; onClose:()=>void
}) {
  const tr = useTranslations('settings');
  const id = useId();
  const bank = type === 'bank';
  const register = entry?.cashRegister;
  const [icon,setIcon] = useState(entry?.icon ?? '');
  const [kind,setKind] = useState(entry?.kind ?? 'BOTH');
  const [primary,setPrimary] = useState(entry?.primary ?? false);
  const [expenses,setExpenses] = useState(entry?.isExpenseDefault ?? false);
  const [incomes,setIncomes] = useState(entry?.isIncomeDefault ?? false);
  const [enabled,setEnabled] = useState(register?.enabled ?? false);
  const [quick,setQuick] = useState(register?.primary ?? false);
  const [bankId,setBankId] = useState(String(register?.defaultBankId ?? banks.find(b => b.isPrimary)?.id ?? ''));
  const title = bank ? (entry ? tr('editBankOrChannel') : tr('newBankOrChannel'))
    : (entry ? tr('editPaymentMethod') : tr('newPaymentMethod'));

  return <PaymentCreditModal title={title} action={action} onClose={onClose} submitLabel={entry ? tr('saveChanges') : tr('add')}>
    {entry && <input type="hidden" name="id" value={entry.id}/>}
    <SettingsSection title={bank ? tr('bankOrChannelDetails') : tr('methodDetails')}>
      <FormField label={bank ? tr('bankOrChannelName') : tr('methodName')} icon="✎" htmlFor={id+'-name'}>
        <input id={id+'-name'} type="text" name="name" defaultValue={entry?.name} readOnly={bank && entry?.canBePrimary === false} required maxLength={80}
          pattern=".*\S.*" title={tr('enterAName')}/>
      </FormField>
      <SelectField name="icon" label={tr('icon')} icon="◇" value={icon} onChange={setIcon}
        options={[{value:'',label:tr('none')},...iconOptions.map(value=>({value,label:value}))]}/>
      {bank ? <>
        <FormField label={tr('ibanOptional')} icon="#" htmlFor={id+'-iban'} className="full">
          <input type="text" id={id+'-iban'} name="iban" defaultValue={entry?.iban ?? ''} maxLength={64} autoCapitalize="characters" spellCheck={false}/>
        </FormField>
        {entry?.canBePrimary !== false && <Toggle name="primary" label={tr('primaryBank')} checked={primary} onChange={setPrimary}/>}
      </> : <SelectField name="kind" label={tr('usage')} icon="⇄" className="full" value={kind} onChange={setKind}
        options={[{value:'BOTH',label:tr('incomeAndExpenses')},...(register?.cash || (!configure && register?.enabled) ? [] : [{value:'EXPENSE',label:tr('expensesOnly')}]),{value:'INCOME',label:tr('incomeOnly')}]}/>}
    </SettingsSection>
    {!bank && <>
      {configure && <input type="hidden" name="cashRegisterManaged" value="1"/>}
      <SettingsSection title={tr('defaultMethod')}>
        {kind !== 'INCOME' && <Toggle name="isExpenseDefault" label={tr('newPayments')} checked={expenses} onChange={setExpenses}/>}
        {kind !== 'EXPENSE' && <Toggle name="isIncomeDefault" label={tr('newIncomingPayments')} checked={incomes} onChange={setIncomes}/>}
      </SettingsSection>
      {configure && kind !== 'EXPENSE' && <SettingsSection title={tr('cashRegister')}>
        {!register?.cash && <Toggle name="cashRegisterEnabled" label={tr('availableOnTheRegister')} checked={enabled} onChange={setEnabled}/>}
        {enabled && (register?.cash ? <p className="muted full">{tr('cashPaymentsAreAssignedToTheCassa')}</p> : <>
          <SelectField name="cashRegisterDefaultBankId" label={tr('automaticReceivingBank')} icon="▥" className="full"
            value={bankId} onChange={setBankId} required options={[{value:'',label:tr('selectBank')},
              ...banks.map(b=>({value:b.id,label:[b.icon,b.name].filter(Boolean).join(' ')}))]}/>
          <Toggle name="cashRegisterPrimary" label={tr('quickPayment')} checked={quick} onChange={setQuick}/>
        </>)}
      </SettingsSection>}
    </>}
  </PaymentCreditModal>;
}
