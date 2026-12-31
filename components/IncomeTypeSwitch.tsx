'use client';

import {useTranslations} from 'next-intl';
import {useRouter, useSearchParams} from 'next/navigation';
import {useOptimistic, useTransition} from 'react';

export default function IncomeTypeSwitch({filter = 'receipts'}: {filter?: 'receipts' | 'fiscal'}) {
  const tr = useTranslations('records');
  const search = useSearchParams();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const key = filter === 'fiscal' ? 'fiscal' : 'incomeType';
  const value = filter === 'fiscal' ? 'yes' : 'receipts';
  const [checked, setOptimisticChecked] = useOptimistic(search.get(key) === value, (_previous: boolean, next: boolean) => next);
  const href = (checked: boolean) => {
    const params = new URLSearchParams(search.toString());
    for (const key of ['page', 'saved', 'error', 'new']) params.delete(key);
    if (checked) params.set(key, value);
    else params.delete(key);
    return `/incomes${params.size ? `?${params}` : ''}`;
  };
  return <div className="switch-toggle-field income-type-switch" aria-busy={pending}>
    <label className="income-type-switch-label">
      <span>{filter === 'fiscal' ? tr('taxRelatedOnly') : tr('receiptsOnly')}</span>
      <span className="switch">
        <input type="checkbox" role="switch" checked={checked} disabled={pending}
          onChange={event => {
            const next = event.currentTarget.checked;
            const target = href(next);
            startTransition(() => {
              setOptimisticChecked(next);
              router.push(target, {scroll: false});
            });
          }}/>
        <span className="slider" aria-hidden="true"/>
      </span>
    </label>
  </div>;
}
