'use client';

import {useState} from 'react';
import PaymentCreditForm, {type FormOptions} from './PaymentCreditForm';
import type {Action} from './PaymentCreditModal';

export default function PaymentCreditCreatePanel(props: FormOptions & {type:'bank'|'method'; action:Action}) {
  const [open,setOpen] = useState(false);
  return <>
    <button type="button" className="btn btn-lg btn-primary" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span> Aggiungi
    </button>
    {open && <PaymentCreditForm {...props} onClose={()=>setOpen(false)}/>}
  </>;
}
