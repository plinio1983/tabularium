'use client';

import {useTranslations} from 'next-intl';
import {receiptMessage} from '@/lib/receipt-message';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import CashRegisterReceiptEditModal from '@/components/CashRegisterReceiptEditModal';
import SettingsModal from '@/app/settings/payment-credit/PaymentCreditModal';

export default function ReceiptActions({id,amount,canEdit,canDelete}:{
  id:number;amount:string;canEdit:boolean;canDelete:boolean
}) {
  const tr = useTranslations('settings');
  const records = useTranslations('records');
  const router=useRouter();
  const [dialog,setDialog]=useState<'edit'|'delete'|null>(null);
  const [error,setError]=useState('');
  function close(){setDialog(null);}
  async function remove() {
    setError('');
    try {
      const result=await fetch('/api/cash-register/receipts/'+id,{method:'DELETE'});
      if (!result.ok) {
        setError(receiptMessage((await result.json()).error || tr('removeFailed'), records));
        return;
      }
      router.refresh();
    } catch {setError(tr('removeOffline'));}
  }
  return <>
    <div className="settings-entity-actions">
      {canDelete && <button className="btn btn-xs btn-danger" aria-haspopup="dialog" onClick={()=>setDialog('delete')}>{tr('remove')}</button>}
      {canEdit && <button className="btn btn-xs btn-primary" aria-haspopup="dialog" onClick={()=>setDialog('edit')}>
        <span className="btn-icon" aria-hidden="true">✎</span> {tr('edit')}
      </button>}
    </div>
    {error && <p className="form-error full" role="alert">{error}</p>}
    {dialog==='edit' && <CashRegisterReceiptEditModal receiptId={id} onClose={close}/>}
    {dialog==='delete' && <SettingsModal title={tr('removeReceipt')} danger action={remove} onClose={close} submitLabel={tr('remove')}>
      <p>{tr.rich('confirmReceiptRemoval', {id, amount, strong: text => <strong>{text}</strong>})}</p>
    </SettingsModal>}
  </>;
}
