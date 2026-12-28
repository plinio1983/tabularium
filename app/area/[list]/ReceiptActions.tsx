'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import CashRegisterReceiptEditModal from '@/components/CashRegisterReceiptEditModal';
import SettingsModal from '@/app/settings/payment-credit/PaymentCreditModal';

export default function ReceiptActions({id,amount,canEdit,canDelete}:{
  id:number;amount:string;canEdit:boolean;canDelete:boolean
}) {
  const router=useRouter();
  const [dialog,setDialog]=useState<'edit'|'delete'|null>(null);
  const [error,setError]=useState('');
  function close(){setDialog(null);}
  async function remove() {
    setError('');
    try {
      const result=await fetch('/api/cash-register/receipts/'+id,{method:'DELETE'});
      if (!result.ok) {
        setError((await result.json()).error || 'Rimozione non riuscita.');
        return;
      }
      router.refresh();
    } catch {setError('Rimozione non riuscita. Verifica la connessione.');}
  }
  return <>
    <div className="settings-entity-actions">
      {canDelete && <button className="btn btn-xs btn-danger" aria-haspopup="dialog" onClick={()=>setDialog('delete')}>Rimuovi</button>}
      {canEdit && <button className="btn btn-xs btn-primary" aria-haspopup="dialog" onClick={()=>setDialog('edit')}>
        <span className="btn-icon" aria-hidden="true">✎</span> Modifica
      </button>}
    </div>
    {error && <p className="form-error full" role="alert">{error}</p>}
    {dialog==='edit' && <CashRegisterReceiptEditModal receiptId={id} onClose={close}/>}
    {dialog==='delete' && <SettingsModal title="Rimuovi scontrino" danger action={remove} onClose={close} submitLabel="Rimuovi">
      <p>Vuoi eliminare definitivamente lo scontrino <strong>#{id}</strong> da <strong>{amount}</strong>?</p>
    </SettingsModal>}
  </>;
}
