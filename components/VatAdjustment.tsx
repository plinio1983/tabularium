'use client';

import {useId, useLayoutEffect, useRef, useState, type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import {FormField} from './FormControls';
import EntityFormActions from './EntityFormActions';
import {useRouter} from 'next/navigation';
import {euro} from '@/lib/money';
import {parseVatReference, reconcileVat, vatDrift, type VatQuarter} from '@/lib/vat-adjustment';

const money = (value: number) => euro(value / 100);
const signed = (value: number) => (value > 0 ? '+' : '') + money(value);
const balanceLabel = (value: number) => value > 0 ? 'IVA da versare' : value < 0 ? 'IVA a credito' : 'Saldo IVA';
const actions: Record<string, string> = {CREATE: 'Inserita', UPDATE: 'Modificata', CANCEL: 'Annullata', RESTORE: 'Ripristinata'};
type Operation = 'save' | 'cancel' | 'restore';

export default function VatAdjustment({data}: {data: VatQuarter}) {
  const {companyId, year, quarter, editable, calculated, settled, entry} = data;
  const active = entry && !entry.cancelled;
  const drift = vatDrift(data);
  const title = quarter + '° trimestre ' + year;
  const dialog = useRef<HTMLDialogElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const router = useRouter();
  const id = useId();
  const [operation, setOperation] = useState<Operation | null>(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const residual = calculated - settled;
  const target = parseVatReference(input);
  const preview = target === null ? null : reconcileVat(calculated, settled, target);
  const baseAmounts = <>
    <span>IVA calcolata <b>{money(calculated)}</b></span>
    <span>Già versato <b>{money(settled)}</b></span>
    <span>{balanceLabel(residual)} prima della rettifica <b>{money(Math.abs(residual))}</b></span>
  </>;
  const open = (operation: Operation) => {
    setOperation(operation);
    setError('');
    const remaining = (entry?.reference ?? calculated) - settled;
    setInput(entry && remaining >= 0 ? (remaining / 100).toFixed(2).replace('.', ',') : '');
  };
  useLayoutEffect(() => {
    if (operation) dialog.current?.showModal();
  }, [operation]);
  useLayoutEffect(() => {
    if (error) errorRef.current?.scrollIntoView({block: 'center'});
  }, [error]);
  const close = () => {
    if (!busy) dialog.current?.close();
  };
  const heading = operation === 'cancel' ? 'Annulla rettifica IVA' : operation === 'restore' ? 'Ripristina rettifica IVA' : 'Riconciliazione IVA';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !operation) return;
    const body = new FormData(event.currentTarget);
    for (const [key, value] of Object.entries({companyId, year, quarter, calculated, settled, operation, version: entry?.version ?? 0})) {
      body.set(key, String(value));
    }
    const attachment = body.get('attachment');
    if (attachment instanceof File && attachment.size > 10 * 1024 * 1024) {
      setError('Il PDF supera 10 MB.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await fetch('/api/vat-adjustments', {method: 'POST', headers: {'x-vat-form': '2'}, body});
      if (!result.ok) {
        setError((await result.json()).error || 'Salvataggio non riuscito.');
        return;
      }
      dialog.current?.close();
      router.refresh();
    } catch {
      setError('Salvataggio non confermato. Aggiorna il report e verifica la rettifica.');
    } finally {
      setBusy(false);
    }
  }

  if (!editable && !active) return null;
  return <section className="vat-reconciliation" id={'rettifica-' + quarter}>
    <div className="vat-reconciliation-top">
      <strong>{title}</strong>
      {active && <span className={drift ? 'vat-review' : 'vat-matched'}>{drift ? 'Da verificare' : 'Riconciliato'}</span>}
      {editable && <button className="btn btn-lg btn-default" type="button" onClick={() => open(entry?.cancelled ? 'restore' : 'save')}>
        {entry?.cancelled ? 'Ripristina rettifica' : active ? drift ? 'Verifica rettifica' : 'Modifica rettifica' :
          <span>Rettifica IVA<span className="hidden-sm-down"> {quarter}° trimestre</span></span>}
      </button>}
    </div>
    {!!drift && <p className="vat-alert">Il calcolo IVA è cambiato di {signed(drift)} dopo la riconciliazione. La rettifica originale resta applicata.</p>}
    {active && <div className="vat-amounts">
      {baseAmounts}
      <span>Rettifica IVA <b>{signed(entry.reference - entry.calculated)}</b></span>
      <span>{balanceLabel(entry.reference + drift - settled)} dopo la rettifica <b>{money(Math.abs(entry.reference + drift - settled))}</b></span>
    </div>}
    {entry && editable && <details>
      <summary>{entry.cancelled ? 'Rettifica annullata · ' : ''}Dettagli e storico ({entry.history.length})</summary>
      {entry.notes && <p>{entry.notes}</p>}
      {entry.attachmentName && <a href={'/api/vat-adjustments?id=' + entry.id} download>Scarica {entry.attachmentName}</a>}
      {entry.history.map((item, index) => <div className="vat-version" key={index}>
        <strong>{actions[item.action]} · {new Date(item.date).toLocaleString('it-IT', {timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'short'})} · {item.author}</strong>
        {item.settled === undefined
          ? <span>IVA calcolata {money(item.calculated)} · Riferimento prima dei versamenti {money(item.reference)}</span>
          : <span>Saldo prima della rettifica {money(item.calculated - item.settled)} · Saldo comunicato {money(item.reference - item.settled)}</span>}
        <span>Rettifica {signed(item.reference - item.calculated)}</span>
        {item.notes && <span>{item.notes}</span>}
        {item.attachmentName && <span>Allegato · {item.attachmentName}</span>}
      </div>)}
      {active && <button className="btn btn-default" type="button" onClick={() => open('cancel')}>Annulla rettifica</button>}
    </details>}
    {editable && operation && createPortal(
      <dialog ref={dialog} className="modal-backdrop app-form-modal vat-editor" aria-labelledby={id + '-title'}
        onClose={() => setOperation(null)} onCancel={event => {if (busy) event.preventDefault();}}
        onMouseDown={event => {if (event.target === event.currentTarget) close();}}>
        <div className="modal-card modal-card-wide entity-form-modal-card">
          <div className="modal-title">
            <div>
              <h3 id={id + '-title'}>{heading}</h3>
              <span className="badge mt-8">{title}</span>
            </div>
            <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label="Chiudi" disabled={busy} onClick={close}>
              <span className="btn-icon" aria-hidden="true">×</span>
            </button>
          </div>
          <form className="card form app-record-form entity-form entity-styled-form inline-create-form" onSubmit={submit}>
            {operation === 'save' ? <>
              <details className="form-section full entity-form-section" open>
                <summary><span><span className="entity-form-section-icon" aria-hidden="true">%</span>Riconciliazione</span></summary>
                <div className="form-section-grid entity-form-section-grid">
                  <div className="vat-amounts full">{baseAmounts}</div>
                  <FormField className="full" label="Importo IVA da versare (F24)" icon="€" htmlFor={id + '-amount'}
                    hint="Inserisci la quota IVA ancora da pagare con l’F24, al netto dei versamenti già registrati. Se non resta nulla da versare, inserisci 0.">
                    <input id={id + '-amount'} name="amount" inputMode="decimal" required maxLength={24} placeholder="0,00"
                      value={input} onChange={event => setInput(event.target.value)} aria-invalid={!!input && target === null}/>
                    {input && target === null && <small className="form-error" role="alert">Inserisci un importo positivo o zero con al massimo due decimali.</small>}
                  </FormField>
                  <div className="vat-amounts full" aria-live="polite">
                    <span>Rettifica IVA <b>{preview ? signed(preview.adjustment) : '—'}</b></span>
                    <span>IVA da versare dopo la rettifica <b>{target === null ? '—' : money(target)}</b></span>
                  </div>
                </div>
              </details>
              <details className="form-section full entity-form-section" open={!!(entry?.notes || entry?.attachmentName)}>
                <summary><span><span className="entity-form-section-icon" aria-hidden="true">▤</span>Note e allegati</span></summary>
                <div className="form-section-grid entity-form-section-grid">
                  <FormField label="Note facoltative" icon="✎" htmlFor={id + '-notes'} className="full">
                    <textarea id={id + '-notes'} name="notes" maxLength={2000} rows={2} defaultValue={entry?.notes}/>
                  </FormField>
                  <FormField label={entry?.attachmentName ? 'Sostituisci allegato' : 'Allegato facoltativo'} icon="＋"
                    htmlFor={id + '-file'} className="full" hint="Allega un PDF fino a 10 MB.">
                    <input id={id + '-file'} type="file" name="attachment" accept="application/pdf,.pdf"/>
                  </FormField>
                  {entry?.attachmentName && <label className="vat-remove full"><input type="checkbox" name="remove" value="yes"/> Rimuovi {entry.attachmentName}</label>}
                </div>
              </details>
            </> : entry && <p className="full">{operation === 'cancel'
              ? 'Vuoi annullare la rettifica di ' + signed(entry.reference - entry.calculated) + '? Lo storico resterà disponibile.'
              : 'Vuoi riapplicare la rettifica di ' + signed(entry.reference - entry.calculated) + '? Il nuovo residuo sarà ' + money(calculated + entry.reference - entry.calculated - settled) + '.'}</p>}
            {error && <p ref={errorRef} className="inline-form-error full" role="alert">{error}</p>}
            <EntityFormActions onCancel={close} submitting={busy} submitDisabled={operation === 'save' && target === null}
              submitLabel={operation === 'save' ? 'Salva rettifica' : operation === 'cancel' ? 'Conferma annullamento' : 'Ripristina'}
              mobileSubmitLabel={operation === 'save' ? 'Salva' : operation === 'cancel' ? 'Conferma' : 'Ripristina'}/>
          </form>
        </div>
      </dialog>, document.body)}
  </section>;
}
