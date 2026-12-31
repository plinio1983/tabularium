'use client';

import {useTranslations} from 'next-intl';
import {useId, useLayoutEffect, useRef, useState, type AriaAttributes} from 'react';
import {createPortal} from 'react-dom';

type Option = {value: string; label?: string; description?: string};
type Props = Pick<AriaAttributes, 'aria-invalid' | 'aria-describedby'> & {
  title: string;
  label: string;
  value: string;
  options: readonly Option[];
  columns: 2 | 3;
  disabled?: boolean;
  allowReselect?: boolean;
  onChange: (value: string) => void;
};

export default function OptionPicker({title, label, value, options, columns, disabled, allowReselect, onChange, ...validation}: Props) {
  const tr = useTranslations('records');
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const selected = options.find(option => option.value === value);
  const text = selected?.label ?? value;

  useLayoutEffect(() => {
    const modal = dialog.current;
    const button = trigger.current;
    if (!open || !modal) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal.showModal();
    const active = modal.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    active?.focus({preventScroll: true});
    active?.scrollIntoView({block: 'nearest'});
    return () => {
      modal.close();
      document.body.style.overflow = previousOverflow;
      button?.focus({preventScroll: true});
    };
  }, [open]);

  return <>
    <button ref={trigger} type="button" className="option-picker-trigger" aria-haspopup="dialog"
      aria-expanded={open} aria-label={`${label}: ${text || title}`} disabled={disabled} {...validation}
      onClick={() => setOpen(true)}>
      <span className="option-picker-value">{text || '—'}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    {open && createPortal(<dialog ref={dialog} className="info-hint-dialog option-picker-dialog" aria-labelledby={titleId}
      onCancel={event => {event.preventDefault(); setOpen(false);}}
      onKeyDown={event => event.stopPropagation()}
      onMouseDown={event => event.stopPropagation()}
      onClick={event => {
        event.stopPropagation();
        if (event.target === event.currentTarget) setOpen(false);
      }}>
      <div className="option-picker-body">
        <header className="info-hint-heading">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label={tr('close')}
            onClick={() => setOpen(false)}>×</button>
        </header>
        <div className="option-picker-grid" style={{gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`}}>
          {options.map(option => <button key={option.value} type="button" aria-pressed={option.value === value}
            className={`btn btn-lg btn-main btn-action${option.value === value ? ' btn-active' : ''}`}
            onClick={() => {
              setOpen(false);
              if (allowReselect || value !== option.value) onChange(option.value);
            }}>
            <span>{option.label ?? option.value}</span>
            {option.description && <small>{option.description}</small>}
          </button>)}
        </div>
      </div>
    </dialog>, document.body)}
  </>;
}
