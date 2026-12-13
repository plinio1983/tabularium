'use client';

import {useState} from 'react';
import {useRecurringStates} from './RecurringStateProvider';

export default function RecurringStateToggle({kind, id, active, archived, returnTo, variant = 'switch'}: {
  kind: 'expense' | 'income'; id: number; active: boolean; archived: boolean; returnTo: string; variant?: 'switch' | 'button';
}) {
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
          throw new Error(payload?.error || 'Salvataggio non riuscito. Riprova.');
        }
        update(kind, id, {active: payload.active, archived: false});
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Salvataggio non riuscito. Riprova.');
      } finally {setOptimisticActive(null); setSaving(false);}
    }}>
    <input type="hidden" name="ids" value={id}/>
    <input type="hidden" name="bulkAction" value={active ? 'deactivate' : 'activate'}/>
    {variant === 'button' ? <button type="submit" role="switch" aria-checked={active} aria-busy={saving} disabled={saving}
      title={archived ? 'Ricorrenza scaduta' : undefined}
      aria-label={saving ? 'Salvataggio in corso' : `${active ? 'Disattiva' : 'Attiva'} ${kind === 'expense' ? 'spesa' : 'entrata'} ricorrente ${id}${archived ? ' (scaduta)' : ''}`}
      className={`btn btn-xs recurring-state-button ${active ? 'btn-primary' : 'btn-default'}`}>
      {active ? 'ON' : 'OFF'}{saving && <span className="recurring-state-loader" aria-hidden="true"/>}
    </button> : <div className="trend-mode-toggle recurring-state-switch report-sliding-toggle" role="group" aria-busy={saving}
      aria-label={`Stato ${kind === 'expense' ? 'spesa' : 'entrata'} ricorrente ${id}${archived ? ' (scaduta)' : ''}`}
      title={archived ? 'Ricorrenza scaduta' : undefined}>
      {[true, false].map(nextActive =>
        <button key={String(nextActive)} type="submit" aria-pressed={active === nextActive} disabled={saving || active === nextActive}
          aria-label={nextActive ? 'Attiva ricorrenza' : 'Disattiva ricorrenza'}
          className={`trend-mode-button${nextActive ? '' : ' is-off'}${active === nextActive ? ' is-active' : ''}`}>
          {nextActive ? 'ON' : 'OFF'}
        </button>)}
    </div>}
    {error ? <span role="alert" className="inline-warning">{error}</span> : null}
  </form>;
}
