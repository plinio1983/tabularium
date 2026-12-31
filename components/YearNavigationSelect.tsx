'use client';

import {useTranslations} from 'next-intl';
import {useRef} from 'react';
import YearDropdown from '@/components/YearDropdown';
import {useRouter} from 'next/navigation';

type YearOption = {
    year: number;
    href: string;
};

export default function YearNavigationSelect({options, year, scroll = true}: { options: YearOption[]; year: number; scroll?: boolean }) {
    const t = useTranslations('common');
    const router = useRouter();
    const control = useRef<HTMLDivElement>(null);

    return <div ref={control} className="year-navigation-select">
        <small className="ml-12 text-muted">{t('fiscalYear')}</small>
        <YearDropdown years={options.map(option => String(option.year))} value={String(year)}
            onChange={value => {
                const option = options.find(item => item.year === Number(value));
                if (!option) return;
                control.current?.dispatchEvent(new Event('tabularium:navigation-start', {bubbles: true}));
                router.push(option.href, {scroll});
            }}/>
    </div>;
}
