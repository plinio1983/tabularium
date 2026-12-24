'use client';

import {useEffect, useLayoutEffect, useRef, useState, type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import {DateField, FormField, SelectField} from '@/components/FormControls';
import AutoGrowTextarea from '@/components/AutoGrowTextarea';
import {euro} from '@/lib/money';
import type {ReceiptChange, ReceiptOptions, ReceiptTaxChange, ReceiptTaxPreview} from '@/lib/receipt-bulk-edit';

const endpoint = '/api/cash-register/receipts/bulk';
const fields = [
  {kind: 'date', icon: '📅', label: 'Data', hint: 'Cambia il giorno mantenendo gli orari originali.'},
  {kind: 'channel', icon: '🏪', label: 'Canale di vendita', hint: 'Assegna un canale e scegli se ricalcolare i conti.'},
  {kind: 'payment', icon: '💳', label: 'Pagamento e accredito', hint: 'Modifica il metodo, il conto o entrambi.'},
  {kind: 'tax', icon: '%', label: 'Fiscalità e IVA', hint: 'Modifica le aliquote o la natura fiscale delle voci.'},
  {kind: 'description', icon: '📝', label: 'Descrizione', hint: 'Sostituisci la descrizione senza modificare le singole voci.'}
] as const;

const taxModes = [
  {value: 'vat', label: 'Solo IVA', hint: 'Sostituisci le aliquote delle sole voci fiscali. Le voci non fiscali restano invariate.'},
  {value: 'fiscal', label: 'Fiscale', hint: 'Rendi fiscali tutte le voci e applica a ciascuna la stessa aliquota.'},
  {value: 'nonFiscal', label: 'Non fiscale', hint: 'Rendi tutte le voci non fiscali e azzera l’IVA. È ammesso solo il pagamento in contanti.'}
] as const;

function TaxSummary({preview, mode, rate}: {preview: ReceiptTaxPreview; mode: ReceiptTaxChange['mode']; rate: ReceiptTaxChange['vatRate']}) {
  return <section className="bulk-edit-date-card receipt-tax-summary" aria-label="Riepilogo modifiche">
    <strong>{mode === 'nonFiscal' ? 'Tutte le voci non fiscali' : mode === 'fiscal' ? 'Tutte le voci fiscali · IVA ' + rate + '%' : 'Solo voci fiscali · IVA ' + rate + '%'}</strong>
    <span>{preview.changed === 1 ? '1 scontrino' : preview.changed + ' scontrini'} · {preview.lines === 1 ? '1 voce da modificare' : preview.lines + ' voci da modificare'}</span>
    <table className={preview.total >= 1000000 ? 'receipt-tax-large' : undefined}>
      <caption>Totali della selezione</caption>
      <thead><tr><th scope="col">Importi</th><th scope="col">Prima</th><th scope="col">Dopo</th></tr></thead>
      <tbody>
        <tr><th scope="row">Fiscale</th><td>{euro(preview.fiscalBefore)}</td><td>{euro(preview.fiscalAfter)}</td></tr>
        <tr><th scope="row">IVA</th><td>{euro(preview.vatBefore)}</td><td>{euro(preview.vatAfter)}</td></tr>
      </tbody>
    </table>
    <small>Totale invariato · {euro(preview.total)}</small>
  </section>;
}

function Toggle({title, hint, checked, onChange}: {title: string; hint: string; checked: boolean; onChange: (value: boolean) => void}) {
  return <div className="bulk-edit-date-card-heading">
    <div><strong>{title}</strong><small>{hint}</small></div>
    <div className="switch-toggle-field switch-clean switch-inline">
      <label className="switch"><input type="checkbox" aria-label={title} checked={checked}
        onChange={event => onChange(event.target.checked)}/><span className="slider"/></label>
    </div>
  </div>;
}

function choices(items: ReceiptOptions['channels']) {
  return [{value: '', label: items.length ? 'Seleziona…' : 'Nessuna opzione disponibile'},
    ...items.map(item => ({value: String(item.id), label: [item.icon, item.name].filter(Boolean).join(' ')}))];
}

export default function ReceiptBulkEditModal({ids, onClose, onSaved}: {ids: number[]; onClose: () => void; onSaved: (count: number) => void}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const [step, setStep] = useState<ReceiptChange['kind'] | null>(null);
  const [options, setOptions] = useState<ReceiptOptions>();
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [taxMode, setTaxMode] = useState<ReceiptTaxChange['mode']>('vat');
  const [rate, setRate] = useState<ReceiptTaxChange['vatRate']>();
  const [preview, setPreview] = useState<ReceiptTaxPreview>();
  const [canConfirmTax, setCanConfirmTax] = useState(false);
  const previewing = step === 'tax' && !preview;
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [channel, setChannel] = useState('');
  const [recalculate, setRecalculate] = useState(false);
  const [method, setMethod] = useState('');
  const [bank, setBank] = useState('');
  const [editMethod, setEditMethod] = useState(false);
  const [editBank, setEditBank] = useState(false);
  const needsOptions = step === 'payment' || step === 'channel';
  const cash = editMethod && options?.methods.some(item => item.id === Number(method) && item.systemRole === 'CASH');
  const selectedBank = cash ? String(options?.banks.find(item => item.isFallback)?.id ?? '') : bank;
  const field = fields.find(item => item.kind === step);

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const viewport = window.visualViewport;
    function fitViewport() {
      modal.style.setProperty('--receipt-height', (viewport?.height || window.innerHeight) + 'px');
      modal.style.setProperty('--receipt-top', (viewport?.offsetTop ?? 0) + 'px');
    }
    fitViewport();
    const frame = requestAnimationFrame(fitViewport);
    viewport?.addEventListener('resize', fitViewport);
    viewport?.addEventListener('scroll', fitViewport);
    window.addEventListener('resize', fitViewport);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', fitViewport);
      viewport?.removeEventListener('scroll', fitViewport);
      window.removeEventListener('resize', fitViewport);
      modal.close();
    };
  }, []);
  useLayoutEffect(() => {title.current?.focus();}, [step, preview]);
  useLayoutEffect(() => {if (error) alert.current?.scrollIntoView({block: "nearest"});}, [error]);
  // A double tap on Riepilogo must not confirm the freshly rendered preview.
  useEffect(() => {
    if (!preview) return;
    const timer = window.setTimeout(() => setCanConfirmTax(true), 500);
    return () => window.clearTimeout(timer);
  }, [preview]);
  useEffect(() => {
    if (!needsOptions || options) return;
    const controller = new AbortController();
    fetch(endpoint, {signal: controller.signal, cache: 'no-store'}).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!controller.signal.aborted) setOptions(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Impossibile caricare le opzioni.');
    });
    return () => controller.abort();
  }, [needsOptions, options, retry]);

  function selectedChange(): ReceiptChange | null {
    if (step === 'date' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return {kind: step, date};
    if (preview && !canConfirmTax) return null;
    if (step === 'tax' && (taxMode === 'nonFiscal' || rate !== undefined))
      return {kind: step, mode: taxMode, ...(taxMode !== 'nonFiscal' && {vatRate: rate}), version: preview?.version};
    if (step === 'description' && description.trim()) return {kind: step, description: description.trim()};
    if (step === 'channel' && channel) return {kind: step, salesChannelId: Number(channel), recalculate};
    if (step === 'payment' && (editMethod || editBank) && (!editMethod || method) && (!editBank || selectedBank))
      return {kind: step, ...(editMethod && {paymentMethodId: Number(method)}), ...(editBank && {bankId: Number(selectedBank)})};
    return null;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const change = selectedChange();
    if (!change || busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(endpoint, {method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ids, change})});
      const result = await response.json();
      if (response.ok && previewing && result.preview?.version) {
        setCanConfirmTax(false);
        setPreview(result.preview);
        setBusy(false);
        return;
      }
      if (!response.ok || previewing || result.updated !== (preview?.changed ?? ids.length)) {
        if (response.status === 409) setPreview(undefined);
        setError(result.error || 'Salvataggio non riuscito.');
        setBusy(false);
        return;
      }
    } catch {
      setError(previewing ? 'Impossibile caricare il riepilogo. Riprova.' : 'Impossibile verificare il salvataggio. Aggiorna la lista prima di riprovare.');
      setBusy(false);
      return;
    }
    const selected = document.querySelectorAll<HTMLInputElement>('input[name="ids"][form="cashRegisterReceiptBulkForm"]:checked');
    selected.forEach(input => {input.checked = false;});
    selected[0]?.dispatchEvent(new Event('change', {bubbles: true}));
    onSaved(preview?.changed ?? ids.length);
    router.refresh();
  }

  return createPortal(<dialog ref={dialog} className="receipt-bulk-dialog bulk-category-modal bulk-edit-fields-modal"
    onClick={event => {
      if (event.target !== dialog.current || busy) return;
      const rect = dialog.current.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }}
    aria-labelledby="receipt-bulk-title" onCancel={event => {event.preventDefault(); if (!busy) onClose();}}>
    <div className="modal-toolbar-card toolbar-card">
      <div className="bulk-edit-toolbar-copy">
        <span className="bulk-edit-toolbar-kicker">Modifica multipla</span>
        <h2 tabIndex={-1} ref={title} id="receipt-bulk-title">{preview ? 'Riepilogo modifiche' : field?.label ?? 'Modifica scontrini'}</h2>
        <p className="muted"><strong>{ids.length}</strong> scontrini selezionati</p>
      </div>
      <button type="button" className="btn btn-neutral btn-icon-only modal-close-button bulk-edit-close-button" aria-label="Chiudi modifica multipla"
        disabled={busy} onClick={onClose}><span className="btn-icon">×</span></button>
    </div>
    <div key={preview ? "preview" : step} className={'bulk-edit-step bulk-edit-step-' + (step ? 'forward' : 'back')}>
      {!step ? <div className="bulk-edit-form bulk-edit-choice-form">
        <div className="bulk-edit-fields-list">
          {fields.map(item => <button key={item.kind} type="button" className="bulk-edit-field-button" onClick={() => setStep(item.kind)}>
            <span className="bulk-edit-field-icon btn-icon" aria-hidden="true">{item.icon}</span>
            <span className="bulk-edit-field-copy"><strong>{item.label}</strong><small>{item.hint}</small></span>
            <span className="bulk-edit-field-status"><span className="btn-icon">›</span></span>
          </button>)}
        </div>
        <div className="bulk-edit-actions"><button type="button" className="btn btn-lg btn-default" onClick={onClose}>Annulla</button></div>
      </div> : <form className="bulk-edit-form" onSubmit={submit}>
        <div className="bulk-edit-dates-content" onChange={() => setError('')}>
          {error && <p ref={alert} role="alert" className="inline-form-error">{error}</p>}
          {needsOptions && !options && (error ? <button type="button" className="btn btn-default" onClick={() => {setError(''); setRetry(retry + 1);}}>Riprova</button> : <p role="status">Caricamento…</p>)}
          <fieldset disabled={busy} className="receipt-bulk-controls">
            {preview && <TaxSummary preview={preview} mode={taxMode} rate={rate}/>}
            {previewing && <section className="bulk-edit-date-card receipt-tax-options">
              <div className="receipt-tax-modes report-sliding-toggle" role="group" aria-label="Tipo di modifica fiscale">
                {taxModes.map(item => <button key={item.value} type="button" className={'trend-mode-button' + (taxMode === item.value ? ' is-active' : '')} aria-pressed={taxMode === item.value}
                  onClick={() => {setTaxMode(item.value); setError('');}}>{item.label}</button>)}
              </div>
              <small className="bulk-edit-dates-hint">{taxModes.find(item => item.value === taxMode)?.hint}</small>
              {taxMode !== 'nonFiscal' && <FormField icon="%" label="Aliquota IVA">
                <div className="receipt-tax-rates" role="group" aria-label="Aliquota IVA">
                  {([0, 4, 10, 22] as const).map(value => <button key={value} type="button"
                    className={'btn btn-lg ' + (value === rate ? 'btn-primary' : 'btn-default')} aria-pressed={value === rate}
                    onClick={() => {setRate(value); setError('');}}>{value}%</button>)}
                </div>
              </FormField>}
            </section>}
            {step === 'date' && <section className="bulk-edit-date-card app-form-wizard">
              <DateField label="Nuova data" name="date" min="1000-01-01" max="9999-12-31" value={date} onChange={setDate} required/>
              <small className="bulk-edit-dates-hint">{field?.hint}</small>
            </section>}
            {step === 'description' && <section className="bulk-edit-date-card app-form-wizard">
              <FormField label="Nuova descrizione" icon="📝" htmlFor="receipt-bulk-description">
                <AutoGrowTextarea id="receipt-bulk-description" required maxLength={200} value={description} onChange={e => setDescription(e.target.value)}/>
              </FormField>
              <small className="bulk-edit-dates-hint">{field?.hint}</small>
            </section>}
            {step === 'channel' && options && <section className="bulk-edit-date-card app-form-wizard">
              <SelectField icon="🏪" name="channel" label="Canale di vendita" value={channel} options={choices(options.channels)} onChange={setChannel} required/>
              <Toggle title="Ricalcola conto di accredito" hint={recalculate ? 'Applica le regole del nuovo canale per ogni metodo.' : 'Mantieni i conti attuali.'}
                checked={recalculate} onChange={setRecalculate}/>
            </section>}
            {step === 'payment' && options && <>
              <section className={'bulk-edit-date-card' + (editMethod ? ' is-active' : '')}>
                <Toggle title="Metodo di pagamento" hint={editMethod ? 'Usa lo stesso metodo per tutti gli scontrini.' : 'Mantieni i metodi attuali.'}
                  checked={editMethod} onChange={value => {setEditMethod(value); setMethod('');}}/>
                {editMethod && <SelectField icon="💳" name="method" label="Nuovo metodo" value={method} options={choices(options.methods)}
                  onChange={setMethod} required/>}
              </section>
              <section className={'bulk-edit-date-card' + (editBank ? ' is-active' : '')}>
                <Toggle title="Conto di accredito" hint={editBank ? (cash ? (selectedBank ? 'I contanti vengono accreditati in Cassa.' : 'Configura il conto Cassa nelle impostazioni.') : 'Usa lo stesso conto per tutti gli scontrini.') : editMethod ? 'Il conto sarà ricalcolato per il nuovo metodo e il canale di ogni scontrino.' : 'Mantieni i conti attuali.'}
                  checked={editBank} onChange={value => {setEditBank(value); setBank('');}}/>
                {editBank && <SelectField icon="🏦" name="bank" label="Nuovo conto" value={selectedBank} disabled={!!cash} options={choices(options.banks.filter(b => !cash || b.isFallback))} onChange={setBank} required/>}
              </section>
            </>}
          </fieldset>
        </div>
        <div className="bulk-edit-actions">
          <button type="button" className="btn btn-lg btn-ghost" disabled={busy} onClick={() => {setError(''); if (preview) setPreview(undefined); else setStep(null);}}><span className="btn-icon">‹</span> Indietro</button>
          <button type="submit" className="btn btn-lg btn-primary" disabled={busy || !selectedChange()}>{previewing ? (busy ? 'Calcolo…' : 'Riepilogo ›') : (busy ? 'Salvataggio…' : '✓ Conferma')}</button>
        </div>
      </form>}
    </div>
  </dialog>, document.body);
}
