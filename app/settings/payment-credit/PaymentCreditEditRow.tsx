'use client';

import {useTranslations} from 'next-intl';
import type {SettingsRights} from '@/lib/access-profile';

import {useState} from 'react';
import PaymentCreditForm, {type Entry, type FormOptions} from './PaymentCreditForm';
import PaymentCreditModal, {type Action} from './PaymentCreditModal';

type Props = Entry & FormOptions & {rights:SettingsRights;
  kindLabel:string; usageCount:number; protectedFromDelete:boolean; updateAction:Action; deleteAction:Action;
};

export default function PaymentCreditEditRow({rights,configure,kindLabel,usageCount,protectedFromDelete,iconOptions,banks,updateAction,deleteAction,...entry}:Props) {
  const tr = useTranslations('settings');
  const [modal,setModal] = useState<'edit'|'delete'|null>(null);
  const close = () => setModal(null);
  return <div className="settings-entity-item">
    <span className="settings-entity-icon" aria-hidden="true">{entry.icon ?? '•'}</span>
    <div className="settings-entity-copy">
      <strong>{entry.name}</strong>
      <span>{kindLabel} · {usageCount} {tr('movementCount', {count: usageCount})}</span>
      <div className="payment-settings-badges">
        {protectedFromDelete && <span className="badge tone-neutral">{tr('system')}</span>}
        {entry.primary && <span className="badge">{tr('primary')}</span>}
        {entry.isExpenseDefault && <span className="badge">{tr('expenseDefault')}</span>}
        {entry.isIncomeDefault && <span className="badge">{tr('incomeDefault')}</span>}
        {entry.cashRegister?.enabled && <span className="badge">{tr('register')}</span>}
      </div>
    </div>
    <div className="settings-entity-actions">
      {rights.remove && !protectedFromDelete && <button type="button" className="btn btn-lg btn-danger" aria-haspopup="dialog" onClick={()=>setModal('delete')}>{tr('remove')}</button>}
      {rights.edit && <button type="button" className="btn btn-lg btn-primary" aria-haspopup="dialog" onClick={()=>setModal('edit')}>
        <span className="btn-icon" aria-hidden="true">✎</span> {tr('edit')}
      </button>}
    </div>
    {modal === 'edit' && <PaymentCreditForm configure={configure} type={entry.kind ? 'method' : 'bank'} entry={entry} iconOptions={iconOptions}
      banks={banks} action={updateAction} onClose={close}/>}
    {modal === 'delete' && !protectedFromDelete && <PaymentCreditModal title={entry.kind ? tr('removeMethod') : tr('removeBankOrChannel')}
      action={deleteAction} onClose={close} submitLabel={tr('remove')} danger>
      <input type="hidden" name="id" value={entry.id}/>
      <p>{tr('remove3')} <strong>{entry.name}</strong> {tr('fromSettings')}</p>
    </PaymentCreditModal>}
  </div>;
}
