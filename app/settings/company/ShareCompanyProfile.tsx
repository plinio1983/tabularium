'use client';

import {useTranslations} from 'next-intl';
import PaymentChoices from '@/components/PaymentChoices';
import {methodText,type ReceivingMethod} from '@/lib/company-receiving-methods';
import {useRef, useState} from 'react';

export default function ShareCompanyProfile({title, text:base, methods=[], single=false}: {
  title:string; text:string; methods?:ReceivingMethod[]; single?:boolean
}) {
  const tr = useTranslations('settings');
  const [selected,setSelected] = useState<number[]>([]);
  const text = [base,...methods.filter((_,i) => selected.includes(i)).map(methodText)].join('\n\n');
  const heading = single ? tr('sharePaymentMethod') : tr('shareCompanyDetails');
  const [native,setNative] = useState(false);
  const mailto = `mailto:?subject=${encodeURIComponent(title.replace(/[\r\n]+/g, ' '))}&body=${encodeURIComponent(text.replace(/\r?\n/g, '\r\n'))}`;
  const dialog = useRef<HTMLDialogElement>(null);
  const [message,setMessage] = useState('');

  function open() {
    setSelected([]);
    setMessage('');
    if (!methods.length) return share();
    setNative(Boolean(navigator.share));
    dialog.current?.showModal();
  }

  async function share() {
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare({title,text}))) {
        await navigator.share({title,text});
        dialog.current?.close();
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
    }
    setNative(false);
    setMessage('');
    if (!dialog.current?.open) dialog.current?.showModal();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(tr('detailsCopied'));
    } catch {
      const preview = dialog.current?.querySelector('pre');
      if (preview) window.getSelection()?.selectAllChildren(preview);
      setMessage(tr('copyTheSelectedTextUsingYourDevice'));
    }
  }

  return <>
    <button className={single ? "company-method-link" : "btn btn-lg btn-default company-share-trigger"} type="button" title={tr('share')} aria-label={single ? tr('share2', {v0: title}) : tr('share')} onClick={open}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
        <path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/>
      </svg>{!single && <span>{tr('share')}</span>}
    </button>
    <dialog ref={dialog} className="company-share" aria-label={heading}>
      <div className="modal-title">
        <h3>{heading}</h3>
        <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label={tr('close')} onClick={() => dialog.current?.close()}>×</button>
      </div>
      <div className="company-share-content">
        {methods.length > 0 && <PaymentChoices multiple methods={methods} selected={selected}
          onChange={values => {setMessage(''); setSelected(values);}}/>}
        <pre tabIndex={0} aria-label={tr('detailsToShare')}>{text}</pre>
      </div>
      {message && <p role="status">{message}</p>}
      <div className="payment-dialog-actions">
        {native ? <button className="btn btn-lg btn-primary" type="button" onClick={share}>{tr('share')}</button> : <a className="btn btn-lg btn-default" href={mailto}
          onClick={() => setMessage(tr('ifYourEmailAppDoesNotOpen'))}>
          {tr('sendEmail')}
        </a>}
        <button className={native ? "btn btn-lg btn-default" : "btn btn-lg btn-primary"} type="button" onClick={copy}>{tr('copyAll')}</button>
      </div>
    </dialog>
  </>;
}
