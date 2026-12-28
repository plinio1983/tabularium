'use client';

import {useState} from 'react';
import {FormField} from '@/components/FormControls';
import SettingsModal from '@/app/settings/payment-credit/PaymentCreditModal';
import {workspaceAction} from './actions';

export default function PersonalWorkspace() {
  const [open,setOpen]=useState(false);
  return <>
    <button className="btn btn-lg btn-primary" type="button" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span> Crea workspace
    </button>
    {open && <SettingsModal title="Workspace personale" submitLabel="✓ Crea e apri" onClose={()=>setOpen(false)} action={workspaceAction}>
      <input type="hidden" name="action" value="create"/>
      <FormField label="Nome workspace" htmlFor="personal-workspace-name" icon="▦">
        <input id="personal-workspace-name" name="name" required maxLength={100} pattern=".*\S.*" placeholder="Es. Studio Rossi"/>
      </FormField>
      <p className="muted">Ne sarai il proprietario. Le società e i dati degli altri workspace resteranno separati.</p>
    </SettingsModal>}
  </>;
}
