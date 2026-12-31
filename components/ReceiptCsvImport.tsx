'use client';

import {receiptMessage} from '@/lib/receipt-message';
import {currencyDecimal} from '@/lib/currency-input';
import {useLocale, useTranslations} from 'next-intl';
import FileDropField from '@/components/FileDropField';
import InfoHint from '@/components/InfoHint';
import {useState} from 'react';
import Link from 'next/link';
import type {ReceiptPreview} from '@/lib/receipt-import';

export default function ReceiptCsvImport() {
  const tr = useTranslations('records');
  const locale = useLocale();
  const labels = {new: tr('new'), duplicate: tr('duplicate2'), conflict: tr('conflict'), invalid: tr('error')};
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ReceiptPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{imported: number; duplicates: number} | null>(null);
  async function send(mode: 'preview' | 'commit') {
    if (!file || busy) return;
    setBusy(true); setError(''); setResult(null);
    const form = new FormData(); form.set('file', file); form.set('mode', mode);
    if (mode === 'commit' && preview) form.set('token', preview.token);
    try {
      const response = await fetch('/api/cash-register/receipts/import', {method: 'POST', body: form});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || tr('importFailed'));
      if (mode === 'preview') setPreview(data);
      else {setResult(data); setPreview(null);}
    } catch (cause) {setError(cause instanceof Error ? receiptMessage(cause.message, tr) : tr('importFailed')); setPreview(null);}
    finally {setBusy(false);}
  }
  const instructions = <>
    <p>{tr('uploadTheFileExportedFromTheReceipt')}</p>
    <p>{tr('includeTheTimeZoneInEachTimestamp')}</p>
  </>;
  return <div className="grid">
    <section className="card" style={{padding: 20}}>
      <div className="info-title-row">
        <h3>{tr('importReceiptsFromCsv')}</h3>
        <InfoHint compactOnly title={tr('csvReceiptImport')}>{instructions}</InfoHint>
      </div>
      <div className="muted info-hint-desktop-text">{instructions}</div>
      <p className="muted">{tr('upTo1000ReceiptsAnd5')}</p>
      <p>{tr('existingEntriesAreSkippedErrorsOrConflicting')}</p>
      <div className="actions-row"><a className="btn btn-lg btn-default" href="/api/cash-register/receipts/import" download>{tr('downloadCsvTemplate')}</a><Link className="btn btn-lg btn-default" href="/incomes?incomeType=receipts">{tr('goToReceipts')}</Link></div>
      <form onSubmit={event => {event.preventDefault(); void send('preview');}}>
        <FileDropField label={tr('receiptCsvFile')} accept=".csv,text/csv" hint={tr('csvUtf8Max5Mb')} maxMB={5}
          required disabled={busy} onSelect={([selected]) => {
            setFile(selected); setPreview(null); setResult(null); setError('');
          }}/>
        <button className="btn btn-lg btn-primary" disabled={!file || busy} type="submit">{busy ? tr('processing') : tr('analyseFile')}</button>
      </form>
      {error ? <p role="alert" className="inline-form-error">{error}</p> : null}
      {result ? <p role="status">{tr('importComplete2')} {result.imported} {tr('receiptsCreated', {count: result.imported})} {result.duplicates} {tr('duplicatesSkipped2', {count: result.duplicates})}</p> : null}
    </section>
    {preview ? <section className="card" style={{padding: 20}}>
      <h3>{tr('importPreview')}</h3>
      <p role="status">{tr('fileUploadedAndAnalysedNew')} {preview.counts.new} {tr('duplicates')} {preview.counts.duplicate} {tr('conflicts')} {preview.counts.conflict} {tr('errors')} {preview.counts.invalid}</p>
      <div className="table-scroll"><table><thead><tr><th>{tr('row')}</th><th>{tr('source')}</th><th>{tr('description')}</th><th>{tr('amount')}</th><th>{tr('outcome')}</th></tr></thead><tbody>{preview.rows.map(row => <tr key={row.line}><td>{row.line}</td><td>{row.origin}</td><td>{row.description}</td><td>{row.amount.replace('.', currencyDecimal(locale))}</td><td><strong>{labels[row.status]}</strong> — {receiptMessage(row.message, tr)}</td></tr>)}</tbody></table></div>
      <button className="btn btn-lg btn-primary" type="button" disabled={busy || !preview.counts.new || !!preview.counts.invalid || !!preview.counts.conflict} onClick={() => void send('commit')}>{busy ? tr('importing') : tr('confirmImportOfReceipts', {count: preview.counts.new})}</button>
    </section> : null}
  </div>;
}
