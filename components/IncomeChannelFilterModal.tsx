'use client';

import {useTranslations} from 'next-intl';
import {useEffect, useId, useRef, useState} from 'react';
import {createPortal} from 'react-dom';

export default function IncomeChannelFilterModal({channels, selected, onApply, onClose, kind = 'income', shared = false}: {
  kind?: 'income' | 'expense';
  shared?: boolean;
  channels: Array<{id: number; name: string; icon: string | null}>;
  selected: ReadonlySet<number> | null;
  onApply: (ids: Set<number> | null) => void;
  onClose: () => void;
}) {
  const t = useTranslations('analytics');
  const [draft, setDraft] = useState(() => new Set(selected ?? channels.map(channel => channel.id)));
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      document.body.style.overflow = overflow;
      trigger?.focus({preventScroll: true});
    };
  }, []);

  const selectedCount = channels.filter(channel => draft.has(channel.id)).length;

  return createPortal(<dialog ref={dialogRef} className="info-hint-dialog income-channel-filter-dialog" aria-labelledby={titleId}
    onCancel={event => {event.preventDefault(); onClose();}}
    onClick={event => {if (event.target === event.currentTarget) onClose();}}>
    <div className="income-channel-filter-content">
      <header className="income-channel-filter-heading">
        <div>
          <span className="income-channel-filter-eyebrow">{t('chartFilter')}</span>
          <h2 id={titleId}>{kind === 'expense' ? t('expenseCategories') : t('salesChannels')}</h2>
          <p>{kind === 'expense' ? t('showExpensesForTheCategoriesYou') : shared ? t('yourSelectionAppliesToBothIncome') : t('showIncomeForTheChannelsYou')}</p>
        </div>
        <button type="button" className="btn btn-neutral btn-icon-only modal-close-button" aria-label={kind === 'expense' ? t('closeCategoryFilter') : t('closeChannelFilter')} onClick={onClose}>×</button>
      </header>
      <div className="income-channel-filter-toolbar">
        <span aria-live="polite"><strong>{selectedCount}</strong> {t('of')} {channels.length} {t('selected')}</span>
        <div className="income-channel-filter-bulk">
          <button type="button" onClick={() => setDraft(new Set(channels.map(channel => channel.id)))}>{t('all')}</button>
          <button type="button" onClick={() => setDraft(new Set())}>{t('none')}</button>
        </div>
      </div>
      <div className="income-channel-filter-options">
        {channels.map(channel => <label key={channel.id} className={draft.has(channel.id) ? 'is-selected' : undefined}>
          <input type="checkbox" checked={draft.has(channel.id)} onChange={event => {
            const checked = event.currentTarget.checked;
            setDraft(current => {const next = new Set(current); if (checked) next.add(channel.id); else next.delete(channel.id); return next;});
          }}/>
          <span className="income-channel-filter-icon" aria-hidden="true">{channel.icon ?? '•'}</span>
          <span className="income-channel-filter-name">{channel.name}</span>
        </label>)}
        {!channels.length ? <p className="muted">{kind === 'expense' ? t('noCategoriesAvailable') : t('noChannelsAvailable')}</p> : null}
      </div>
      <footer className="income-channel-filter-footer">
        <button type="button" className="btn btn-default" onClick={onClose}>{t('cancel')}</button>
        <button type="button" className="btn btn-primary" onClick={() => {
          onApply(channels.every(channel => draft.has(channel.id)) ? null : draft);
          onClose();
        }}>{t('showResults')}</button>
      </footer>
    </div>
  </dialog>, document.body);
}
