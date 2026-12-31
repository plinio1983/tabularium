'use client';

import {useTranslations} from 'next-intl';
import {useId, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';

export type Action = (data: FormData) => void | Promise<void>;

export default function PaymentCreditModal({title, submitLabel, action, onClose, danger, submitDisabled, children}: {
  title: string; submitLabel: ReactNode; submitDisabled?: boolean; action: Action; onClose: () => void; danger?: boolean; children: ReactNode;
}) {
  const tr = useTranslations('settings');
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    const viewport = window.visualViewport;
    const measure = () => {
      dialog.style.setProperty('--visible-height', (viewport?.height || window.innerHeight)+'px');
      dialog.style.setProperty('--visible-top', (viewport?.offsetTop ?? 0)+'px');
    };
    measure();
    const frame = requestAnimationFrame(measure);
    viewport?.addEventListener('resize', measure);
    viewport?.addEventListener('scroll', measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', measure);
      viewport?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      dialog.close();
      document.body.style.overflow = previous;
    };
  }, []);

  function close() {
    if (!submitting.current) onClose();
  }

  async function submit(data: FormData) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try { await action(data); }
    finally { onClose(); }
  }

  return createPortal(<dialog ref={ref} className="payment-settings-dialog" aria-labelledby={titleId}
    onCancel={event => {event.preventDefault(); close();}}
    onMouseDown={event => {if (event.target === event.currentTarget) close();}}>
    <form action={submit} aria-busy={busy} onInvalidCapture={event => {
      const section = event.target instanceof Element && event.target.closest('details');
      if (section) section.open = true;
    }}>
      <div className="modal-title">
        <h3 id={titleId}>{title}</h3>
        <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label={tr('close')} disabled={busy} onClick={close}>×</button>
      </div>
      <div className="payment-settings-fields app-record-form entity-form entity-styled-form" inert={busy}>
        {children}
      </div>
      <footer>
        <button type="button" className="btn btn-lg btn-default" disabled={busy} onClick={close}>{tr('cancel')}</button>
        <button type="submit" className={'btn btn-lg '+(danger ? 'btn-danger' : 'btn-primary')} disabled={busy || submitDisabled}>
          {busy ? (danger ? tr('removing') : tr('saving')) : submitLabel}
        </button>
      </footer>
    </form>
  </dialog>,document.body);
}

export function SettingsSection({title,children,initiallyOpen=true}: {title:string; children:ReactNode; initiallyOpen?:boolean}) {
  return <details className="form-section full entity-form-section" open={initiallyOpen}>
    <summary>{title}</summary>
    <div className="form-section-grid entity-form-section-grid">{children}</div>
  </details>;
}
