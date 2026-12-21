'use client';

import FloatingFeedback from './FloatingFeedback';
import PaymentChoices from './PaymentChoices';
import type {PaymentOption} from '@/lib/proforma-payment-options';
import {createPortal} from 'react-dom';
import {useEffect, useRef, useState, type FormEvent} from 'react';

export default function ProformaActions({id,number,email,company,options}:{
  id:number; number:string; email:string; company:string; options:PaymentOption[]
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode,setMode] = useState<'mail'|'download'|null>(null);
  const [include,setInclude] = useState(true);
  const [selection,setSelection] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [sent,setSent] = useState(false);
  const mail = mode === 'mail';
  const index = options.findIndex(item => item.key === selection);
  const missing = include && index < 0;

  function open(action:'download'|'mail') {
    const preferred = options.filter(item => item.preferred);
    setSelection(options.length === 1 ? options[0].key : preferred.length === 1 ? preferred[0].key : null);
    setInclude(options.length > 0);
    setSent(false);
    setError('');
    setMode(action);
  }

  useEffect(() => {
    if (!mode) return;
    const modal = dialog.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal.showModal();
    return () => {modal.close(); document.body.style.overflow = previous;};
  },[mode]);

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || missing) return;
    const form = new FormData(event.currentTarget);
    const payment = include ? selection : null;
    const body = mail ? {recipient:form.get('recipient'),subject:form.get('subject'),message:form.get('message'),payment}
      : {download:true,payment};
    setBusy(true);
    setError('');
    try {
      const result = await fetch('/api/incomes/'+id+'/proforma',{method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      if (!result.ok || mail) {
        const data = await result.json().catch(() => null);
        if (!result.ok || !data?.sent) throw new Error(data?.error || 'Operazione non riuscita. Verifica la sessione.');
        setSent(true);
      } else {
        if (!result.headers.get('content-type')?.startsWith('application/pdf')) throw new Error('PDF non disponibile. Verifica la sessione.');
        const url = URL.createObjectURL(await result.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = number+'.pdf';
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url),60000);
      }
      setMode(null);
    } catch (reason) {
      setError(reason instanceof TypeError ? (mail ? 'Connessione interrotta. Verifica se il messaggio è stato inviato.' : 'Connessione interrotta. Riprova.') :
        reason instanceof Error ? reason.message : 'Operazione non riuscita.');
    } finally {setBusy(false);}
  }

  return <>
    <button className="btn btn-lg btn-option" type="button" aria-haspopup="dialog" onClick={() => open('download')}>
      <span className="btn-icon" aria-hidden="true">↓</span> Scarica PDF</button>
    <button className="btn btn-lg btn-option" type="button" aria-haspopup="dialog" onClick={() => open('mail')}>
      <span className="btn-icon" aria-hidden="true">✉</span> Invia PDF per email</button>
    {sent && <FloatingFeedback onClose={() => setSent(false)}>Email inviata.</FloatingFeedback>}
    {mode && createPortal(<dialog className="pf-mail" ref={dialog} onCancel={e => {e.preventDefault(); if (!busy) setMode(null);}}
      aria-label={mail ? 'Invia PDF per email' : 'Scarica PDF'}>
      <form onSubmit={submit}>
        <div className="modal-title">
          <div>
            <h3>{mail ? 'Invia PDF per email' : 'Scarica PDF'}</h3>
            <small>Proforma {number}</small>
          </div>
          <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label="Chiudi"
            disabled={busy} onClick={() => setMode(null)}>×</button>
        </div>
        <div className="pf-export-content" inert={busy}>
          {mail && <>
            <label>Destinatario<input name="recipient" type="email" required defaultValue={email}/></label>
            <label>Oggetto<input name="subject" required maxLength={180} defaultValue={`Proforma ${number} · ${company}`.slice(0,180)}/></label>
            <label>Messaggio<textarea name="message" rows={7} required maxLength={5000} defaultValue={`Gentile Cliente,\n\nin allegato trova la proforma relativa al suo ordine.\n\nCordiali saluti,\n${company}`}/></label>
          </>}
          <label className="switch-toggle-field switch-clean switch-inline wide pf-include">
            <span>Includere dati di pagamento</span>
            <span className="switch">
              <input type="checkbox" role="switch" checked={include} disabled={!options.length}
                onChange={event => {setInclude(event.target.checked);setError('');}}/>
              <span className="slider" aria-hidden="true"/>
            </span>
          </label>
          {!options.length && <small>Nessun metodo configurato. Puoi aggiungerne uno in Dati azienda.</small>}
          {include && <PaymentChoices methods={options} selected={index < 0 ? [] : [index]}
            onChange={([i]) => {setSelection(options[i].key);setError('');}}/>}
        </div>
        {mail && missing && <small role="status">Scegli un metodo o disattiva lo switch.</small>}
        {error && <p className="pf-error" role="alert">{error}</p>}
        <div className="payment-dialog-actions">
          <button type="button" className="btn btn-lg btn-default" disabled={busy} onClick={() => setMode(null)}>Annulla</button>
          <button type="submit" className="btn btn-lg btn-primary" disabled={busy || missing}>
            {mail ? (busy ? 'Invio…':'Invia') : (busy ? 'Attendi…':'Scarica PDF')}
          </button>
        </div>
      </form>
    </dialog>,document.body)}
  </>;
}
