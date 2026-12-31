'use client';
import {trackingMessage} from '@/lib/tracking-message';
import {useTranslations} from 'next-intl';
import FloatingFeedback from './FloatingFeedback';
import {useEffect, useState} from 'react';
import ProductTrackingEditor, {type TrackingEditorRecord} from '@/components/ProductTrackingEditor';
import {useRouter} from 'next/navigation';

export default function ProductTrackingBulkController() {
  const tr = useTranslations('tracking');
  const router = useRouter();
  const [feedback, setFeedback] = useState<{tone: 'success' | 'error' | 'info'; text: string} | null>(null);
  const [editing, setEditing] = useState<{record: TrackingEditorRecord; returnTo: string} | null>(null);
  useEffect(() => {
    let disposed = false;
    let loading = false;
    const edit = async (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const trigger = target.closest<HTMLElement>('[data-tracking-edit-id]');
      if (!trigger) return;
      event.preventDefault();
      if (loading || trigger.getAttribute('aria-disabled') === 'true') return;
      loading = true;
      trigger.setAttribute('aria-busy', 'true');
      try {
        const response = await fetch(`/api/product-trackings/${trigger.dataset.trackingEditId}/edit-data`, {cache: 'no-store'});
        const record = await response.json();
        if (!response.ok) throw new Error(record.error || tr('couldNotLoadTheTrackingRecord'));
        const url = new URL(window.location.href);
        ['saved', 'error'].forEach(key => url.searchParams.delete(key));
        if (!disposed) setEditing({record, returnTo: `${url.pathname}${url.search}`});
      } catch (error) {
        if (!disposed) setFeedback({tone: 'error', text: error instanceof Error ? trackingMessage(error.message, tr) : tr('couldNotLoadTheTrackingRecord')});
      } finally {loading = false; trigger.removeAttribute('aria-busy');}
    };
    document.addEventListener('click', edit);
    return () => {disposed = true; document.removeEventListener('click', edit);};
  }, [tr]);
  useEffect(() => {
    let busy = false;
    const syncSelection = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || target.name !== 'ids' || target.getAttribute('form') !== 'trackingBulkForm') return;
      document.querySelectorAll<HTMLInputElement>('input[name="ids"][form="trackingBulkForm"]').forEach(input => {
        if (input.value === target.value) input.checked = target.checked;
      });
    };
    const submit = async (event: SubmitEvent) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || form.id !== 'trackingBulkForm') return;
      event.preventDefault();
      if (busy) return;
      const button = event.submitter;
      if (!(button instanceof HTMLButtonElement)) return;
      const ids = [...new Set(Array.from(document.querySelectorAll<HTMLInputElement>('input[name="ids"][form="trackingBulkForm"]:checked')).map(input => input.value))];
      if (!ids.length) return;
      const action = button.value;
      if (action === 'delete' && !window.confirm(tr('deleteSelectedTrackingRecordsAndAllTheir', {v0: ids.length}))) return;
      busy = true;
      form.setAttribute('aria-busy', 'true');
      setFeedback({tone: 'info', text: action === 'delete' ? tr('deleting') : tr('preparingArchive')});
      try {
        const data = new FormData();
        ids.forEach(id => data.append('ids', id));
        data.set('bulkAction', action);
        const response = await fetch('/api/product-trackings/bulk', {method: 'POST', body: data});
        if (!response.ok) {const result = await response.json(); throw new Error(result.error || tr('actionFailed'));}
        if (action === 'delete') {
          document.querySelectorAll<HTMLInputElement>('input[form="trackingBulkForm"]').forEach(input => {input.checked = false;});
          document.querySelector<HTMLInputElement>('input[name="ids"][form="trackingBulkForm"]')?.dispatchEvent(new Event('change', {bubbles: true}));
          setFeedback({tone: 'success', text: tr('trackingRecordsDeleted')});
          router.refresh();
        } else {
          const url = URL.createObjectURL(await response.blob());
          const link = document.createElement('a');
          link.href = url; link.download = tr(action === 'invoices' ? 'invoiceArchive' : 'documentArchive');
          document.body.appendChild(link); link.click(); link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          setFeedback({tone: 'success', text: tr('archiveReady')});
        }
      } catch (error) {
        setFeedback({tone: 'error', text: error instanceof Error ? trackingMessage(error.message, tr) : tr('actionFailed')});
      } finally {busy = false; form.removeAttribute('aria-busy');}
    };
    document.addEventListener('submit', submit);
    document.addEventListener('change', syncSelection, true);
    return () => {
      document.removeEventListener('submit', submit);
      document.removeEventListener('change', syncSelection, true);
    };
  }, [router, tr]);
  return <>
    {feedback && <FloatingFeedback tone={feedback.tone} onClose={() => setFeedback(null)}>{feedback.text}</FloatingFeedback>}
    {editing && <ProductTrackingEditor key={editing.record.id} initiallyOpen record={editing.record} returnTo={editing.returnTo} onClose={() => setEditing(null)}/>}
  </>;
}
