'use client';

import {useTranslations} from 'next-intl';
import {useFormStatus} from 'react-dom';

function DeleteButton({blocked}: {blocked: boolean}) {
  const tr = useTranslations('settings');
  const {pending} = useFormStatus();
  return <button type="submit" className="btn btn-lg btn-danger" disabled={blocked || pending}>
    <span className="btn-icon">🗑</span> {pending ? tr('deleting') : tr('deleteCompany')}
  </button>;
}

export default function CompanyDeleteForm({id, name, blockedReason, action}: {
  id: number; name: string; blockedReason?: string; action: (formData: FormData) => Promise<void>;
}) {
  const tr = useTranslations('settings');
  return <form action={action} className="company-settings-delete-form" onSubmit={event => {
    if (blockedReason || !window.confirm(tr('permanentlyDeleteThisCannotBeUndoneIf', {v0: name}))) event.preventDefault();
  }}>
    <input type="hidden" name="id" value={id}/>
    <DeleteButton blocked={Boolean(blockedReason)}/>
  </form>;
}
