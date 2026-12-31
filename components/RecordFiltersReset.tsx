'use client';

import {useTranslations} from 'next-intl';
import Link from 'next/link';
import {prepareRecordFilterReset} from '@/lib/live-search';

export default function RecordFiltersReset({href}: {href: string}) {
  const tr = useTranslations('records');
  return <Link className="btn btn-xs btn-neutral recurring-active-filters-reset" href={href}
    onNavigate={() => prepareRecordFilterReset(href)}>
    <span className="btn-icon" aria-hidden="true">×</span> {tr('reset')}
  </Link>;
}
