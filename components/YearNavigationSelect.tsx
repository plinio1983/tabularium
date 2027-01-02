'use client';

import {useAccountingYear} from './AccountingYear';
import {useTranslations} from 'next-intl';
import {useRef} from 'react';
import YearDropdown from '@/components/YearDropdown';

type YearOption = {
    year: number;
    href: string;
};

export default function YearNavigationSelect({options, year, scroll = true}: { options: YearOption[]; year: number; scroll?: boolean }) {
    const t = useTranslations('common');
    const {navigate} = useAccountingYear();
    const control = useRef<HTMLDivElement>(null);

    return <div ref={control} className="year-navigation-select">
        <small className="ml-12 text-muted">{t('fiscalYear')}</small>
        <YearDropdown allowReselect years={options.map(option => String(option.year))} value={String(year)}
            onChange={value => {
                const option = options.find(item => item.year === Number(value));
                if (!option) return;
                control.current?.dispatchEvent(new Event('tabularium:navigation-start', {bubbles: true}));
                navigate(option.year, option.href, scroll);
            }}/>
    </div>;
}
