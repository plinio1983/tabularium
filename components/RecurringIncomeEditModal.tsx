'use client';

import {useTranslations} from 'next-intl';
import FloatingFeedback from './FloatingFeedback';
import {useEffect, useRef, useState, type ComponentProps, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import RecurringIncomeForm from './RecurringIncomeForm';
import {useRecurringStates} from './RecurringStateProvider';

type FormProps = ComponentProps<typeof RecurringIncomeForm>;
type Item = NonNullable<FormProps['initial']> & {id: number};

function Editor({item, onClose, onSaved, ...options}: Pick<FormProps, 'channels' | 'customers' | 'methods' | 'banks'> & {
  item: Item; onClose: () => void; onSaved: () => void;
}) {
  const tr = useTranslations('records');
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    card.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({preventScroll: true});
    };
  }, []);
  return createPortal(<div className="modal-backdrop app-form-modal app-wizard-modal" role="dialog" aria-modal="true" aria-label={tr('editRecurringIncome')}
    onMouseDown={event => {if (event.target === event.currentTarget) onClose();}}
    onKeyDown={event => {
      if (event.key === 'Escape') {event.stopPropagation(); onClose();}
      if (event.key !== 'Tab') return;
      const controls = Array.from(card.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]') ?? []).filter(element => element.getClientRects().length);
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {event.preventDefault(); last?.focus();}
      if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first?.focus();}
    }}>
    <div ref={card} className="modal-card modal-card-wide app-wizard-modal-card">
      <div className="modal-title"><div><h3>{tr('editRecurringIncome')}</h3><p className="muted">{tr('changesApplyToFutureEntries')}</p></div>
        <button className="btn btn-neutral btn-icon-only modal-close-button" type="button" onClick={onClose} aria-label={tr('closeRecurringIncomeEditor')}><span className="btn-icon">×</span></button>
      </div>
      <RecurringIncomeForm {...options} initial={item} editId={item.id} action="" cancelHref="/recurring-incomes" onCancel={onClose} onSaved={onSaved}/>
    </div>
  </div>, document.body);
}

export default function RecurringIncomeEditModal({items, children, ...options}: Pick<FormProps, 'channels' | 'customers' | 'methods' | 'banks'> & {items: Item[]; children: ReactNode}) {
  const tr = useTranslations('records');
  const {records} = useRecurringStates();
  const [selected, setSelected] = useState<Item | null>(null);
  const [saved, setSaved] = useState(false);
  const router = useRouter();
  function open(trigger: HTMLElement) {
    const item = items.find(item => item.id === Number(trigger.dataset.recurringIncomeEditId));
    if (item) {
      const state = records[`income:${item.id}`];
      trigger.closest('details')?.removeAttribute('open');
      trigger.focus({preventScroll: true}); setSaved(false);
      setSelected(state ? {...item, isActive: state.active} : item);
    }
  }
  return <div className="recurring-incomes-editor" onClickCapture={event => {
    if (!(event.target instanceof Element)) return;
    const trigger = event.target.closest<HTMLElement>('[data-recurring-income-edit-id]');
    if (!trigger || (trigger.tagName === 'TR' && event.target.closest('a, button, input, select, textarea, label'))) return;
    event.preventDefault(); event.stopPropagation(); open(trigger);
  }} onKeyDown={event => {
    if (!(event.target instanceof HTMLElement) || !event.target.matches('tr[data-recurring-income-edit-id]') || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault(); open(event.target);
  }}>
    {saved ? <FloatingFeedback onClose={() => setSaved(false)}>{tr('recurringIncomeUpdated')}</FloatingFeedback> : null}
    {children}
    {selected ? <Editor key={selected.id} {...options} item={selected} onClose={() => setSelected(null)} onSaved={() => {setSelected(null); setSaved(true); router.refresh();}}/> : null}
  </div>;
}
