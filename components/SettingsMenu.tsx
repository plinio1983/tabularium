'use client';

import {useTranslations} from 'next-intl';

import Link from 'next/link';
import {useEffect, useState} from 'react';
import MonthlyReportIcon from '@/components/MonthlyReportIcon';
import CashRegisterIcon from '@/components/CashRegisterIcon';
import {useCompanyTimeZone} from '@/components/CompanyTimeZoneProvider';
import {lastCompletedMonthInTimeZone} from '@/lib/company-time';

function currentMonthReportHref(timeZone: string) {
    const completed = lastCompletedMonthInTimeZone(timeZone);
    return `/months/${completed.year}/${completed.month}?mode=overall&returnTo=${encodeURIComponent('/')}`;
}

const mainMenuLinks = [
    {href: (_timeZone: string) => '/', label: 'home', icon: '⌂'},
    {href: currentMonthReportHref, label: 'report', icon: <MonthlyReportIcon/>},
    {href: (_timeZone: string) => '/incomes/cash-register', label: 'register', icon: <CashRegisterIcon/>},
    {href: (_timeZone: string) => '/clients', label: 'clients', icon: '♙'},
    {href: (_timeZone: string) => '/suppliers', label: 'suppliers', icon: '◇'},
    {href: (_timeZone: string) => '/employees', label: 'employees', icon: '♙'},
    {href: (_timeZone: string) => '/expenses/payments', label: 'payments', icon: '↗'},
    {href: (_timeZone: string) => '/incomes/credits', label: 'credits', icon: '↙'},
    {href: (_timeZone: string) => '/expenses/import', label: 'importData', icon: '⬆'},
    {href: (_timeZone: string) => '/product-trackings', label: 'products', icon: '▤'},
] as const;

export default function SettingsMenu() {
    const t = useTranslations('navigation');
    const timeZone = useCompanyTimeZone();
    const [isOpen, setIsOpen] = useState(false);
    const [returnHref, setReturnHref] = useState('/incomes');

    function closeMenu() {
        setIsOpen(false);
    }

    function openMenu() {
        setReturnHref(window.location.pathname + window.location.search);
        setIsOpen(true);
    }

    useEffect(() => {
        if (!isOpen) return;

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') closeMenu();
        };

        document.addEventListener('keydown', onKeyDown);
        document.body.classList.add('settings-menu-open');

        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.body.classList.remove('settings-menu-open');
        };
    }, [isOpen]);

    return <div className="settings-menu-shell">
        <button
            className="settings-trigger"
            type="button"
            aria-label={t('openMenu')}
            aria-expanded={isOpen}
            aria-controls="settings-drawer"
            onClick={openMenu}
        >
            <span className="burger-menu-icon btn-icon" aria-hidden="true"><span/><span/><span/></span>
        </button>

        {isOpen ?
            <button className="settings-drawer-backdrop" type="button" aria-label={t('closeMenu')} onClick={closeMenu}/> : null}

        <aside id="settings-drawer" className={isOpen ? 'settings-drawer is-open' : 'settings-drawer'} aria-hidden={!isOpen}>
            <div className="settings-drawer-header">
                <div className="settings-drawer-heading">
                    <h2>{t('menu')}</h2>
                </div>
                <button className="btn btn-neutral btn-icon-only modal-close-button settings-drawer-close" type="button" aria-label={t('closeMenu')} onClick={closeMenu}><span className="btn-icon">×</span></button>
            </div>
            <nav className="settings-drawer-nav" aria-label={t('side')}>
                {mainMenuLinks.map(link => <Link key={link.label} href={link.href(timeZone) === '/incomes/cash-register' ? `/incomes/cash-register?returnTo=${encodeURIComponent(returnHref)}` : link.href(timeZone)} onClick={closeMenu}>
                        <span className="settings-drawer-item-icon" aria-hidden="true">{link.icon}</span>
                        <span>{t(link.label)}</span>
                    </Link>)}
                <Link href="/settings" onClick={closeMenu}>
                    <span className="settings-drawer-item-icon" aria-hidden="true">⚙</span>
                    <span>{t('settings')}</span>
                    <span className="settings-drawer-item-arrow" aria-hidden="true">›</span>
                </Link>
            </nav>
        </aside>
    </div>;
}
