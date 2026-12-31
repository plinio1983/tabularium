'use client';

import {useTranslations} from 'next-intl';
import {useState} from 'react';
import {FormField} from '@/components/FormControls';
import SettingsModal from '@/app/settings/payment-credit/PaymentCreditModal';
import {workspaceAction} from './actions';

export default function PersonalWorkspace() {
  const tr = useTranslations('settings');
  const [open,setOpen]=useState(false);
  return <>
    <button className="btn btn-lg btn-primary" type="button" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span> {tr('createWorkspace')}
    </button>
    {open && <SettingsModal title={tr('personalWorkspace')} submitLabel={tr('createAndOpen')} onClose={()=>setOpen(false)} action={workspaceAction}>
      <input type="hidden" name="action" value="create"/>
      <FormField label={tr('workspaceName')} htmlFor="personal-workspace-name" icon="▦">
        <input id="personal-workspace-name" name="name" required maxLength={100} pattern=".*\S.*" placeholder={tr('eGRossiStudio')}/>
      </FormField>
      <p className="muted">{tr('youWillOwnThisWorkspaceCompaniesAnd')}</p>
    </SettingsModal>}
  </>;
}
