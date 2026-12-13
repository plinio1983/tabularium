'use client';

import {Suspense, useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import YearNavigationSelect from '@/components/YearNavigationSelect';
import ReportMobileModeSwitch from '@/components/ReportMobileModeSwitch';
import ReportMobileYearNavigation from '@/components/ReportMobileYearNavigation';

export default function ReportYearControls({options, mobileOptions, year}: {options: Array<{year: number; href: string}>; mobileOptions?: Array<{year: number; href: string}>; year: number}) {
    const [header, setHeader] = useState<HTMLElement | null>(null);
    useEffect(() => {
        setHeader(document.getElementById('report-mobile-year-control'));
    }, []);

    return <>
        <div className="report-desktop-year-control"><YearNavigationSelect options={options} year={year} scroll={false}/></div>
        <div className="report-mobile-mode-control"><Suspense fallback={null}><ReportMobileModeSwitch/></Suspense></div>
        {header ? createPortal(<ReportMobileYearNavigation options={mobileOptions ?? options} year={year}/>, header) : null}
    </>;
}
