'use client';

import {useTranslations} from 'next-intl';
import {useState} from 'react';
import {useRecurringStates} from './RecurringStateProvider';

export default function RecurringStateToggle({kind, id, active, archived, returnTo, variant = 'switch'}: {
  kind: 'expense' | 'income'; id: number; active: boolean; archived: boolean; returnTo: string; variant?: 'switch' | 'button';
}) {
  const tr = useTranslations('records');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [optimisticActive, setOptimisticActive] = useState<boolean | null>(null);
  const {records, update} = useRecurringStates();
  const state = records[`${kind}:${id}`] ?? {active, archived};
  active = optimisticActive ?? state.active;
  archived = state.archived;
  const action = `/api/recurring-${kind === 'expense' ? 'expenses' : 'incomes'}/bulk?returnTo=${returnTo}`;
  return <form className="recurring-state-control" action={action} method="post" data-in-place-submit="true"
    onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}
    onSubmit={async event => {
      event.preventDefault();
      if (saving) return;
      const body = new FormData(event.currentTarget);
      setOptimisticActive(!active);
      setSaving(true);
      setError('');
      try {
        const response = await fetch(action, {method: 'POST', headers: {accept: 'application/json'}, body});
        const payload = await response.json().catch(() => null);
        if (!response.ok || payload?.ok !== true || typeof payload.active !== 'boolean') {
          throw new Error(payload?.error || tr('saveFailedTryAgain'));
        }
        update(kind, id, {active: payload.active, archived: false});
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : tr('saveFailedTryAgain'));
      } finally {setOptimisticActive(null); setSaving(false);}
    }}>
    <input type="hidden" name="ids" value={id}/>
    <input type="hidden" name="bulkAction" value={active ? 'deactivate' : 'activate'}/>
    {variant === 'button' ? <button type="submit" role="switch" aria-checked={active} aria-busy={saving} disabled={saving}
      title={archived ? tr('recurrenceExpired') : undefined}
      aria-label={saving ? tr('saving3') : tr('recurringAction', {action: active ? tr('disable') : tr('enable'), kind: kind === 'expense' ? tr('expense2') : tr('income5'), id, suffix: archived ? tr('expired') : ''})}
      className={`btn btn-xs recurring-state-button ${active ? 'btn-primary' : 'btn-default'}`}>
      {active ? 'ON' : 'OFF'}{saving && <span className="recurring-state-loader" aria-hidden="true"/>}
    </button> : <div className="trend-mode-toggle recurring-state-switch report-sliding-toggle" role="group" aria-busy={saving}
      aria-label={tr('recurringStatus', {v0: kind === 'expense' ? tr('expense2') : tr('income5'), v1: id, v2: archived ? tr('expired') : ''})}
      title={archived ? tr('recurrenceExpired') : undefined}>
      {[true, false].map(nextActive =>
        <button key={String(nextActive)} type="submit" aria-pressed={active === nextActive} disabled={saving || active === nextActive}
          aria-label={nextActive ? tr('enableRecurrence') : tr('disableRecurrence')}
          className={`trend-mode-button${nextActive ? '' : ' is-off'}${active === nextActive ? ' is-active' : ''}`}>
          {nextActive ? 'ON' : 'OFF'}
        </button>)}
    </div>}
    {error ? <span role="alert" className="inline-warning">{error}</span> : null}
  </form>;
}
