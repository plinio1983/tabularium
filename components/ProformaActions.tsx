'use client';

import FloatingFeedback from './FloatingFeedback';
import {createPortal} from 'react-dom';
import {useEffect, useRef, useState, type FormEvent} from 'react';

export default function ProformaActions({id,number,email,company}:{id:number;number:string;email:string;company:string}) {
  const url = `/api/incomes/${id}/proforma`;
  const dialog = useRef<HTMLDialogElement>(null);
  const [host,setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [sent,setSent] = useState(false);
  async function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(Object.fromEntries(new FormData(event.currentTarget)))});
      const data = await result.json().catch(() => null);
      if (!data) throw new Error('Risposta non valida. Verifica la connessione e la sessione.');
      if (!result.ok || !data.sent) throw new Error(data.error || 'Invio non riuscito.');
      setSent(true);
      dialog.current?.close();
    } catch (reason) {
      setError(reason instanceof TypeError ? 'Connessione interrotta. Verifica se il messaggio è stato inviato.' :
        reason instanceof Error ? reason.message : 'Invio non riuscito.');
    } finally {setBusy(false);}
  }
  return <>
    <a className="btn btn-lg btn-option" download href={url}><span className="btn-icon" aria-hidden="true">↓</span> Scarica PDF</a>
    <button className="btn btn-lg btn-option" type="button" aria-haspopup="dialog" onClick={() => {
      setSent(false); setError(''); dialog.current?.showModal();
    }}><span className="btn-icon" aria-hidden="true">✉</span> Invia PDF per email</button>
    {sent && <FloatingFeedback onClose={() => setSent(false)}>Email inviata.</FloatingFeedback>}
    {host && createPortal(<dialog className="pf-mail" ref={dialog} onCancel={e => {if (busy) e.preventDefault();}} aria-label="Invia PDF per email">
      <form onSubmit={send}>
        <h3>Invia proforma {number}</h3>
        <label>Destinatario<input name="recipient" type="email" required defaultValue={email}/></label>
        <label>Oggetto<input name="subject" required maxLength={180} defaultValue={`Proforma ${number} · ${company}`.slice(0,180)}/></label>
        <label>Messaggio<textarea name="message" rows={7} required maxLength={5000} defaultValue={`Gentile Cliente,\n\nin allegato trova la proforma relativa al suo ordine.\n\nCordiali saluti,\n${company}`}/></label>
        <small>Allegato · {number}.pdf</small>
        {error && <p className="pf-error" role="alert">{error}</p>}
        <div className="pf-tools pf-mail-actions">
          <button type="button" className="btn btn-lg btn-default" disabled={busy} onClick={() => dialog.current?.close()}>Annulla</button>
          <button type="submit" className="btn btn-lg btn-primary" disabled={busy}>{busy ? 'Invio…':'Invia'}</button>
        </div>
      </form>
    </dialog>, host)}
  </>;
}
