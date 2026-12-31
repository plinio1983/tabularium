'use client';

import {useTranslations} from 'next-intl';
import {useRecurringStates} from './RecurringStateProvider';
import {badgeClass} from '@/lib/expense-ui';

export default function RecurringDetailState({kind = 'expense', id, active, archived, variant}: {
  kind?: 'expense' | 'income'; id: number; active: boolean; archived: boolean; variant: 'badge' | 'summary' | 'text' | 'progress';
}) {
  const tr = useTranslations('records');
  const {records} = useRecurringStates();
  const state = records[`${kind}:${id}`] ?? {active, archived};
  const label = state.archived ? tr('archivedRule') : state.active ? tr('activeRule') : tr('disabledRule');
  if (variant === 'progress') return <div className="record-detail-progress" aria-label={label}>
    <span style={{width: state.active ? '100%' : '0%'}}/>
  </div>;
  if (variant === 'text') return <strong>{state.archived ? tr('archivedState') : state.active ? tr('activeState') : tr('disabled')}</strong>;
  return <span className={badgeClass(state.archived ? 'tone-neutral' : state.active ? 'tone-yes' : 'tone-critical')}>
    {variant === 'summary' ? label : state.archived ? 'ARCHIVIATA' : state.active ? 'ON' : 'OFF'}
  </span>;
}
