'use client';

import {useTranslations} from 'next-intl';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {exportLabels} from '@/lib/export-labels';

type ExportRequest = {href: string; ids?: string[]; order?: string[]};
type Format = 'csv' | 'pdf';

type ExportMessage = (key: 'exportFailed' | 'downloadFailed') => string;

async function requestExport({href, ids, order}: ExportRequest, format: Format | 'count', t: ExportMessage, signal?: AbortSignal) {
  const url = new URL(href);
  const orderedSearch = !ids && order?.length && format !== 'count';
  const body = ids || orderedSearch ? new URLSearchParams() : undefined;
  if (orderedSearch) {
    body?.set('scope', 'search');
    body?.set('order', order.join(','));
  }
  ids?.forEach(id => body?.append('ids', id));
  (body ?? url.searchParams).set('format', format);
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET', body, signal, headers: {Accept: 'application/json'}, redirect: 'error',
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || t('exportFailed'));
  }
  return response;
}

export async function downloadExport(request: ExportRequest, format: Format, t: ExportMessage, signal?: AbortSignal) {
  const response = await requestExport(request, format, t, signal);
  const filename = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1];
  if (!filename) throw new Error(t('downloadFailed'));
  const blob = await response.blob();
  if (signal?.aborted) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export default function ExportDataModal() {
  const [request, setRequest] = useState<ExportRequest | null>(null);
  useEffect(() => {
    function open(event: Event) {
      setRequest((event as CustomEvent<ExportRequest>).detail);
    }
    function search(event: MouseEvent) {
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[data-bulk-search-export]');
      if (!link || !link.href || link.getAttribute('aria-disabled') === 'true') return;
      event.preventDefault();
      const form = link.closest('form');
      const order = form ? Array.from(form.elements)
        .filter((input): input is HTMLInputElement => input instanceof HTMLInputElement && input.name === 'ids' && !!input.getClientRects().length)
        .map(input => input.value) : undefined;
      setRequest({href: link.href, order});
    }
    document.addEventListener('export-data:open', open);
    document.addEventListener('click', search, true);
    return () => {
      document.removeEventListener('export-data:open', open);
      document.removeEventListener('click', search, true);
    };
  }, []);
  return request && <ExportDialog request={request} close={() => setRequest(null)}/>;
}

function ExportDialog({request, close}: {request: ExportRequest; close: () => void}) {
  const nav = useTranslations('navigation');
  const t = useTranslations('common');
  const dialog = useRef<HTMLDialogElement>(null);
  const download = useRef<AbortController | null>(null);
  const [count, setCount] = useState(request.ids?.length);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const entity = new URL(request.href).pathname.split('/').pop() as keyof typeof exportLabels;

  useEffect(() => {
    const modal = dialog.current!;
    const controller = new AbortController();
    modal.showModal();
    if (!request.ids) {
      requestExport(request, 'count', t, controller.signal)
        .then(response => response.json())
        .then(result => setCount(result.count))
        .catch(err => {if (!controller.signal.aborted) setError(err instanceof Error ? err.message : t('exportFailed'));});
    }
    return () => {
      controller.abort();
      download.current?.abort();
      modal.close();
    };
  }, [request, t]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!count || download.current) return;
    const format = new FormData(event.currentTarget).get('format') as Format;
    const controller = new AbortController();
    download.current = controller;
    setBusy(true);
    setError('');
    try {
      await downloadExport({...request, order: request.order?.length === count ? request.order : undefined}, format, t, controller.signal);
      if (controller.signal.aborted) return;
      close();
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : t('exportFailed'));
    } finally {
      download.current = null;
      setBusy(false);
    }
  }

  return <dialog className="bulk-confirmation-dialog export-data-dialog" ref={dialog} aria-labelledby="export-heading"
    onCancel={close}>
    <form onSubmit={submit}>
      <h2 id="export-heading">{t('export')}</h2>
      <button className="export-close" type="button" aria-label={t('close')} onClick={close}>×</button>
      <p><strong>{nav(entity)}</strong> · {request.ids ? t('selectedRows') : t('allResults')}</p>
      <p aria-live="polite">{count != null ? t('items', {count}) : !error && t('counting')}</p>
      <fieldset disabled={busy}>
        <legend>{t('format')}</legend>
        <label><input type="radio" name="format" value="csv" autoFocus defaultChecked/>
          <span><strong>CSV</strong><small>{t('csvHelp')}</small></span></label>
        <label><input type="radio" name="format" value="pdf"/>
          <span><strong>PDF</strong><small>{t('pdfHelp')}</small></span></label>
      </fieldset>
      {error && <p role="alert" className="text-critical">{error}</p>}
      <div className="bulk-confirmation-actions">
        <button type="button" className="btn btn-lg btn-default" onClick={close}>{t('cancel')}</button>
        <button type="submit" className="btn btn-lg btn-primary" disabled={busy || !count}>
          {busy ? t('generating') : t('export')}
        </button>
      </div>
    </form>
  </dialog>;
}
