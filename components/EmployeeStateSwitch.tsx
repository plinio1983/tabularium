'use client';

import {useTranslations} from 'next-intl';
import {useEffect, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';

export default function EmployeeStateSwitch({id, active}: {id: number; active: boolean}) {
  const tr = useTranslations('records');
  const router = useRouter();
  const [selected, setSelected] = useState(active);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const sending = useRef(false);
  useEffect(() => setSelected(active), [active]);

  async function change(next: boolean) {
    if (sending.current || next === selected) return;
    const previous = selected;
    sending.current = true;
    setSelected(next);
    setSaving(true);
    setError('');
    const body = new FormData();
    body.set('_action', next ? 'activate' : 'deactivate');
    try {
      const response = await fetch(`/api/employees/${id}`, {method: 'POST', headers: {accept: 'application/json'}, body});
      const result = await response.json();
      if (!response.ok || result.ok !== true || result.active !== next) throw new Error(result.error || tr('saveFailedTryAgain'));
      router.refresh();
    } catch (cause) {
      setSelected(previous);
      setError(cause instanceof Error ? cause.message : tr('saveFailedTryAgain'));
    } finally {
      sending.current = false;
      setSaving(false);
    }
  }

  return <div>
    <div className="trend-mode-toggle employee-state-switch report-sliding-toggle" role="group" aria-label={tr('employmentStatus')} aria-busy={saving}>
      {[true, false].map(next => <button key={String(next)} type="button" aria-pressed={selected === next}
        disabled={saving || selected === next} onClick={() => void change(next)}
        className={`btn-lg trend-mode-button${next ? '' : ' is-off'}${selected === next ? ' is-active' : ''}`}>
        {next ? tr('ongoing') : tr('suspended')}
      </button>)}
    </div>
    {error && <span role="alert" className="inline-warning">{error}</span>}
  </div>;
}
