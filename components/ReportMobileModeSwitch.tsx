'use client';

import ReportPeriodTypeSwitch from './ReportPeriodTypeSwitch';
import {usePathname, useSearchParams} from 'next/navigation';

export default function ReportMobileModeSwitch() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const mode = searchParams.get('mode') === 'fiscal' ? 'fiscal' : 'overall';

    function modeHref(nextMode: 'overall' | 'fiscal') {
        const query = new URLSearchParams(searchParams.toString());
        query.set('mode', nextMode);
        return `${pathname}?${query}`;
    }

    return <ReportPeriodTypeSwitch value={mode} className="" ariaLabel="Modalità report"
        options={[{value: 'overall', label: 'Complessivo', href: modeHref('overall')},
            {value: 'fiscal', label: 'Fiscale', href: modeHref('fiscal')}]}/>;
}
