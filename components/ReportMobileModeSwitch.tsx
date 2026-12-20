'use client';

import ReportPeriodTypeSwitch from './ReportPeriodTypeSwitch';
import {usePathname, useSearchParams} from 'next/navigation';

export default function ReportMobileModeSwitch() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const rawMode = searchParams.get('mode');
    const mode = rawMode === 'vat' || rawMode === 'fiscal' ? rawMode : 'overall';

    function modeHref(nextMode: 'overall' | 'fiscal' | 'vat') {
        const query = new URLSearchParams(searchParams.toString());
        query.set('mode', nextMode);
        return `${pathname}?${query}`;
    }

    return <ReportPeriodTypeSwitch value={mode} className="" ariaLabel="Modalità report"
        options={[{value: 'overall', label: 'Complessivo', href: modeHref('overall')},
            {value: 'fiscal', label: 'Fiscale', href: modeHref('fiscal')},
            {value: 'vat', label: 'IVA', href: modeHref('vat')}]}/>;
}
