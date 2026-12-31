'use client';

import {useTranslations} from 'next-intl';
import ReportPeriodTypeSwitch from './ReportPeriodTypeSwitch';
import {usePathname, useSearchParams} from 'next/navigation';

export default function ReportMobileModeSwitch() {
  const t = useTranslations('analytics');
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const rawMode = searchParams.get('mode');
    const mode = rawMode === 'vat' || rawMode === 'fiscal' ? rawMode : 'overall';

    function modeHref(nextMode: 'overall' | 'fiscal' | 'vat') {
        const query = new URLSearchParams(searchParams.toString());
        query.set('mode', nextMode);
        return `${pathname}?${query}`;
    }

    return <ReportPeriodTypeSwitch value={mode} className="" ariaLabel={t('reportMode')}
        options={[{value: 'overall', label: t('overall'), href: modeHref('overall')},
            {value: 'fiscal', label: t('tax'), href: modeHref('fiscal')},
            {value: 'vat', label: t('vat'), href: modeHref('vat')}]}/>;
}
