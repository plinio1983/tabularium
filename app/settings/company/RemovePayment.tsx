'use client';

import {useState} from 'react';
import {removeCompanyPayment} from './actions';

export default function RemovePayment({id,version,position,title}: {
  id:number; version:string; position:number; title:string
}) {
  const [busy,setBusy] = useState(false);
  async function remove() {
    if (busy || !window.confirm('Rimuovere “'+title+'” dai dati di pagamento aziendali? Le Proforma già salvate resteranno invariate.')) return;
    const form = new FormData();
    form.set('id',String(id));
    form.set('version',version);
    form.set('position',String(position));
    setBusy(true);
    try {
      const result = await removeCompanyPayment(form);
      if (result.error) window.alert(result.error);
    } catch {
      window.alert('Rimozione non riuscita. Riprova.');
    } finally {setBusy(false);}
  }
  return <button type="button" className="company-method-link remove" title="Rimuovi"
    aria-label={busy ? 'Rimozione…' : 'Rimuovi '+title} disabled={busy} onClick={remove}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>
    </svg>
  </button>;
}
