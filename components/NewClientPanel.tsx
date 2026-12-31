'use client';
import {useTranslations} from 'next-intl';
import { useEffect, useState } from 'react';
import ClientFormFields from '@/components/ClientFormFields';
import EntityFormActions from '@/components/EntityFormActions';

export default function NewClientPanel({ initialOpen = false, salesChannels }: { initialOpen?: boolean; salesChannels: Array<{id: number; name: string; icon?: string | null}> }) {
  const tr = useTranslations('records');
  const [open, setOpen] = useState(initialOpen);
  const [action, setAction] = useState('/api/clients');
  useEffect(() => {
    const handler = (event: MouseEvent) => { if ((event.target as HTMLElement)?.closest('[data-client-new]')) { event.preventDefault(); setOpen(true); } };
    document.addEventListener('click', handler); return () => document.removeEventListener('click', handler);
  }, []);
  useEffect(() => { setAction(`/api/clients?returnTo=${encodeURIComponent(`${location.pathname}${location.search}`)}`); }, []);
  return <>{open ? <div className="modal-backdrop app-form-modal" role="dialog" aria-modal="true" aria-label={tr('addNewCustomer')} onMouseDown={() => setOpen(false)}><div className="modal-card modal-card-wide entity-form-modal-card" onMouseDown={event => event.stopPropagation()}>
    <div className="modal-title"><div><h3>{tr('newCustomer')}</h3><p className="muted">{tr('enterTheCustomerDetails')}</p></div><button aria-label={tr('close')} className="btn btn-neutral btn-icon-only modal-close-button" type="button" onClick={() => setOpen(false)}><span className="btn-icon">×</span></button></div>
    <form className="card form app-record-form entity-form entity-styled-form inline-create-form" action={action} method="post"><ClientFormFields salesChannels={salesChannels}/><EntityFormActions onCancel={() => setOpen(false)} submitLabel={tr('saveCustomer')}/></form>
  </div></div> : null}</>;
}
