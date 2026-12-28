'use client';

import type {SettingsRights} from '@/lib/access-profile';

import {useState} from 'react';
import PaymentCreditForm, {type Entry, type FormOptions} from './PaymentCreditForm';
import PaymentCreditModal, {type Action} from './PaymentCreditModal';

type Props = Entry & FormOptions & {rights:SettingsRights;
  kindLabel:string; usageCount:number; protectedFromDelete:boolean; updateAction:Action; deleteAction:Action;
};

export default function PaymentCreditEditRow({rights,configure,kindLabel,usageCount,protectedFromDelete,iconOptions,banks,updateAction,deleteAction,...entry}:Props) {
  const [modal,setModal] = useState<'edit'|'delete'|null>(null);
  const close = () => setModal(null);
  return <div className="settings-entity-item">
    <span className="settings-entity-icon" aria-hidden="true">{entry.icon ?? '•'}</span>
    <div className="settings-entity-copy">
      <strong>{entry.name}</strong>
      <span>{kindLabel} · {usageCount} {usageCount === 1 ? 'movimento' : 'movimenti'}</span>
      <div className="payment-settings-badges">
        {protectedFromDelete && <span className="badge tone-neutral">Sistema</span>}
        {entry.primary && <span className="badge">Principale</span>}
        {entry.isExpenseDefault && <span className="badge">Predefinito spese</span>}
        {entry.isIncomeDefault && <span className="badge">Predefinito incassi</span>}
        {entry.cashRegister?.enabled && <span className="badge">Registratore</span>}
      </div>
    </div>
    <div className="settings-entity-actions">
      {rights.remove && !protectedFromDelete && <button type="button" className="btn btn-lg btn-danger" aria-haspopup="dialog" onClick={()=>setModal('delete')}>Rimuovi</button>}
      {rights.edit && <button type="button" className="btn btn-lg btn-primary" aria-haspopup="dialog" onClick={()=>setModal('edit')}>
        <span className="btn-icon" aria-hidden="true">✎</span> Modifica
      </button>}
    </div>
    {modal === 'edit' && <PaymentCreditForm configure={configure} type={entry.kind ? 'method' : 'bank'} entry={entry} iconOptions={iconOptions}
      banks={banks} action={updateAction} onClose={close}/>}
    {modal === 'delete' && !protectedFromDelete && <PaymentCreditModal title={entry.kind ? 'Rimuovi metodo' : 'Rimuovi banca o canale'}
      action={deleteAction} onClose={close} submitLabel="Rimuovi" danger>
      <input type="hidden" name="id" value={entry.id}/>
      <p>Vuoi rimuovere <strong>{entry.name}</strong> dalle impostazioni?</p>
    </PaymentCreditModal>}
  </div>;
}
