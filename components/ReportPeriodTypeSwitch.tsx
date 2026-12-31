'use client';

import {useTranslations} from 'next-intl';
import Link from 'next/link';
import {useEffect, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';

type Option = {value: string; label: string; mobileLabel?: string; href: string};

export default function ReportPeriodTypeSwitch({value, options, ariaLabel, className = 'report-period-type-toggle'}: {value: string; options: Option[]; ariaLabel?: string; className?: string}) {
    const t = useTranslations('analytics');
    const router = useRouter();
    const [selected, setSelected] = useState(value);
    const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => setSelected(value), [value]);
    useEffect(() => () => {
        if (pending.current) clearTimeout(pending.current);
    }, []);

    return <div className={`trend-mode-toggle report-sliding-toggle ${className}`.trim()} role="group" aria-label={ariaLabel ?? t('periodType')}>
        {options.map(option => <Link key={option.value} scroll={false} href={option.href}
            className={`btn-lg trend-mode-button${selected === option.value ? ' is-active' : ''}`}
            aria-current={selected === option.value ? 'page' : undefined}
            onClick={event => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                if (pending.current) clearTimeout(pending.current);
                setSelected(option.value);
                // Changing period also changes the route segment and remounts this control.
                // Let the indicator reach its destination before replacing the page.
                const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240;
                pending.current = setTimeout(() => router.push(option.href, {scroll: false}), delay);
            }}
        >{option.mobileLabel ? <>
            <span className="period-switch-label period-switch-label-desktop">{option.label}</span>
            <span className="period-switch-label period-switch-label-mobile">{option.mobileLabel}</span>
        </> : option.label}</Link>)}
    </div>;
}
