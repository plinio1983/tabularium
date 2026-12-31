'use client';
import {trackingMessage} from '@/lib/tracking-message';

import {useTranslations} from 'next-intl';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {appendFlash} from '@/lib/flash';
import {preparePageReturn} from '@/lib/page-transition';

export default function ProductTrackingDelete({id, returnTo = '/product-trackings', className = 'btn btn-lg btn-danger'}: {id: number; returnTo?: string; className?: string}) {
  const tr = useTranslations('tracking');
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <>
    <button type="button" title={tr('delete')} aria-label={tr('deleteTrackingRecord')} className={className} disabled={busy} onClick={async () => {
      if (busy || !window.confirm(tr('deleteTheTrackingRecordAndAllIts'))) return;
      setBusy(true); setError('');
      try {
        const response = await fetch(`/api/product-trackings/${id}`, {method: 'DELETE'});
        if (!response.ok) throw new Error((await response.json()).error || tr('couldNotDeleteTheTrackingRecord'));
        preparePageReturn(returnTo); router.push(appendFlash(returnTo, {saved: 'deleted'})); router.refresh();
      } catch (err) {setError(err instanceof Error ? err.message : tr('couldNotDeleteTheTrackingRecord')); setBusy(false);}
    }}><span className="btn-icon" aria-hidden="true">{busy ? '…' : '🗑'}</span> {tr('delete')}</button>
    {error && <p role="alert" className="form-error">{trackingMessage(error, tr)}</p>}
  </>;
}
