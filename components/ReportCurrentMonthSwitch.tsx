'use client';

import {useTranslations} from 'next-intl';
import {useOptimistic, useTransition} from 'react';
import {usePathname, useRouter, useSearchParams} from 'next/navigation';
import {reportCurrentMonthHref} from '@/lib/report-period-selection';

export default function ReportCurrentMonthSwitch({checked}: {checked: boolean}) {
  const t = useTranslations('analytics');
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [optimisticChecked, setOptimisticChecked] = useOptimistic(checked, (_previous: boolean, next: boolean) => next);
  return <div className="switch-toggle-field report-current-month-switch" aria-busy={pending}>
    <label className="report-current-month-label">
      <span>{t('includeCurrentMonth')}</span>
      <span className="switch">
        <input type="checkbox" role="switch" checked={optimisticChecked} disabled={pending} onChange={event => {
          const next = event.currentTarget.checked;
          const href = reportCurrentMonthHref(pathname, query.toString(), next);
          startTransition(() => {
            setOptimisticChecked(next);
            router.replace(href, {scroll: false});
          });
        }}/>
        <span className="slider" aria-hidden="true"/>
      </span>
    </label>
  </div>;
}
