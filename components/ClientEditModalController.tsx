'use client';
import {useTranslations} from 'next-intl';
import { useEffect, useState } from 'react';
import ClientFormFields from '@/components/ClientFormFields';
import EntityFormActions from '@/components/EntityFormActions';

type Customer = { id: number; businessName: string; alias: string | null; email: string | null; vatNumber: string | null; taxCodeSdi: string | null; pec: string | null; iban: string | null; swift: string | null; internalNotes: string | null; defaultSalesChannelId: number | null };
export default function ClientEditModalController({salesChannels}: {salesChannels: Array<{id: number; name: string; icon?: string | null}>}) {
  const tr = useTranslations('records');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [returnTo, setReturnTo] = useState('/clients');
  useEffect(() => {
    const handler = async (event: MouseEvent) => {
      const trigger = (event.target as HTMLElement)?.closest<HTMLElement>('[data-client-edit-id]');
      if (!trigger) return; event.preventDefault();
      const id = Number(trigger.dataset.clientEditId); if (!id) return;
      const response = await fetch(`/api/clients/${id}/edit-data`, { cache: 'no-store' });
      if (!response.ok) return window.alert(tr('couldNotLoadTheCustomer'));
      setReturnTo(`${location.pathname}${location.search}`); setCustomer(await response.json());
    };
    document.addEventListener('click', handler); return () => document.removeEventListener('click', handler);
  }, []);
  return customer ? <div className="modal-backdrop app-form-modal" role="dialog" aria-modal="true" aria-label={tr('editCustomer')} onMouseDown={() => setCustomer(null)}><div className="modal-card modal-card-wide entity-form-modal-card" onMouseDown={event => event.stopPropagation()}>
    <div className="modal-title"><div><h3>{tr('editCustomer')}</h3><p className="muted">{tr('updateDetailsFor')} {customer.businessName}.</p></div><button aria-label={tr('close')} className="btn btn-neutral btn-icon-only modal-close-button" type="button" onClick={() => setCustomer(null)}><span className="btn-icon">×</span></button></div>
    <form className="card form app-record-form entity-form entity-styled-form inline-create-form" action={`/api/clients/${customer.id}?returnTo=${encodeURIComponent(returnTo)}`} method="post"><ClientFormFields customer={customer} salesChannels={salesChannels}/><EntityFormActions onCancel={() => setCustomer(null)} submitLabel={tr('saveChanges')}/></form>
  </div></div> : null;
}
