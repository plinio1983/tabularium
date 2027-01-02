'use client';

import AccountingYearPicker from './AccountingYear';
import {useTranslations} from 'next-intl';

import BackTrigger from '@/components/BackTrigger';
import {Suspense} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import MainNav from '@/components/MainNav';
import SettingsMenu from '@/components/SettingsMenu';
import NotificationBell from '@/components/NotificationBell';
import UserMenu from '@/components/UserMenu';
import ExpenseNewTriggerButton from '@/components/ExpenseNewTriggerButton';
import InfoHint from '@/components/InfoHint';
import ProductTrackingHeaderTitle from '@/components/ProductTrackingHeaderTitle';
import SettingsMobileHeader, {isSettingsPath} from '@/components/SettingsMobileHeader';
import logoHorizontal from '../public/img/tabularium-logo-horiz.png';

type Props = {
    slot: 'header' | 'footer';
    workspaceName?: string;
    userName?: string | null;
};

function isCompactMobileHeaderPath(pathname: string) {
    return /^\/expenses\/\d+$/.test(pathname)
        || /^\/recurring-expenses\/\d+$/.test(pathname)
        || /^\/recurring-incomes\/\d+$/.test(pathname)
        || /^\/incomes\/\d+$/.test(pathname)
        || /^\/suppliers\/\d+$/.test(pathname)
        || /^\/employees\/\d+$/.test(pathname)
        || /^\/product-trackings\/\d+(?:\/edit)?$/.test(pathname)
        || pathname === '/product-trackings/new'
        || /^\/clients\/\d+$/.test(pathname)
        || pathname === '/expenses/new'
        || pathname === '/expenses/counter'
        || pathname === '/recurring-expenses/new'
        || pathname === '/incomes/new'
        || pathname === '/incomes/cash-register';
}

function isChromeHiddenPath(pathname: string) {
    return pathname === '/login' || pathname.startsWith('/register') || pathname.startsWith('/admin');
}

function isFooterHiddenPath(pathname: string) {
    return pathname === '/incomes/cash-register';
}

function DesktopHeader({
                           compactOnMobile = false,
                           ledgerKind = null,
                           reportPage = false,
                           employeePage = false,
                           clientPage = false,
                           supplierPage = false,
                           productTrackingPage = false,
                           companyPage = false,
                           importPage = false,
                           settingsPage = false,
                           dashboardPage = false,
                           incomePage = false,
                           expensePage = false,
                           recurringExpensePage = false,
                           recurringIncomePage = false,
                           notificationsPage = false,
                           workspaceName, userName
                       }: {
    compactOnMobile?: boolean;
    ledgerKind?: 'credits' | 'payments' | null;
    reportPage?: boolean;
    employeePage?: boolean;
    clientPage?: boolean;
    supplierPage?: boolean;
    productTrackingPage?: boolean;
    companyPage?: boolean;
    importPage?: boolean;
    settingsPage?: boolean;
    dashboardPage?: boolean;
    incomePage?: boolean;
    expensePage?: boolean;
    recurringExpensePage?: boolean;
    recurringIncomePage?: boolean;
    notificationsPage?: boolean;
    workspaceName?: string;
    userName?: string | null
}) {
    const t = useTranslations('navigation');
    const common = useTranslations('common');
    const className = `${compactOnMobile ? "nav compact-mobile-header-path fixed" : "nav fixed"}${ledgerKind ? " ledger-page-header" : ""}${reportPage ? " report-page-header" : ""}${employeePage ? " employee-page-header" : ""}${clientPage ? " client-page-header" : ""}${supplierPage ? " supplier-page-header" : ""}${productTrackingPage ? " product-tracking-page-header" : ""}${companyPage ? " company-page-header" : ""}${importPage ? " import-page-header" : ""}${settingsPage ? " settings-page-header" : ""}${dashboardPage ? " dashboard-page-header" : ""}${incomePage ? " income-page-header" : ""}${expensePage ? " expense-page-header" : ""}${recurringExpensePage ? " recurring-expense-page-header" : ""}${recurringIncomePage ? " recurring-income-page-header" : ""}`;

    return <div className={`${className}${notificationsPage ? ' notifications-page-header' : ''}`}>
        {/*<div className="site-header-brand compact hidden-md-up">*/}
        {/*    <img className="site-header-logo" src={logoIcon.src} alt="Tabularium" width={logoIcon.width} height={logoIcon.height} />*/}
        {/*</div>*/}
        <div className="site-header-brand">
            <img className="site-header-logo" src={logoHorizontal.src} alt="Tabularium" width={logoHorizontal.width}
                 height={logoHorizontal.height}/>
        </div>
        {notificationsPage ? <div className="notifications-mobile-header-actions">
            <BackTrigger href="/">{t('dashboard')}</BackTrigger>
        </div> : null}
        {productTrackingPage ? <div className="product-tracking-mobile-header-actions">
            <ProductTrackingHeaderTitle/>
        </div> : null}
        {ledgerKind ? <div className="ledger-mobile-header-actions">
            <div className="info-title-row">
                <h2>{ledgerKind === 'payments' ? t('payments') : t('credits')}</h2>
                <InfoHint compactOnly title={ledgerKind === 'payments' ? t('payments') : t('credits')}>
                    {ledgerKind === 'payments' ? t('paymentsHelp') : t('creditsHelp')}
                </InfoHint>
            </div>
        </div> : null}
        {reportPage ? <div className="report-mobile-header-actions" id="report-mobile-year-control"/> : null}

        {settingsPage ? <Suspense fallback={null}><SettingsMobileHeader/></Suspense> : null}
        {importPage ? <div className="import-mobile-header-actions" aria-label={t('importActions')}>
            <BackTrigger href="/"
                  aria-label={t('dashboardBack')}>
                {common('back')}
            </BackTrigger>
        </div> : null}
        {companyPage ? <div className="company-mobile-header-actions" aria-label={t('companyActions')}>
            <BackTrigger href="/settings"
                  aria-label={common('back')}><span
                className="company-header-back-label">{common('back')}</span></BackTrigger>
            <button className="btn btn-lg btn-primary" type="button" data-company-new><span
                className="btn-icon btn-icon-add">＋</span>{t('newCompany')}
            </button>
        </div> : null}
        {dashboardPage ? <div className="dashboard-mobile-header-actions" aria-label={t('dashboardActions')}>
            <Suspense fallback={null}>
                <ExpenseNewTriggerButton className="btn btn-lg btn-primary" floatingLabel={t('expense')}>
                    <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>{t('expense')}
                </ExpenseNewTriggerButton>
            </Suspense>
            <button className="btn btn-lg btn-primary" type="button" data-income-new>
                <span className="btn-icon btn-icon-add" aria-hidden="true">＋</span>{t('income')}
            </button>
        </div> : null}
        {incomePage ? <div className="income-mobile-header-actions" aria-label={t('incomeActions')}>
            <Link className="btn btn-lg btn-secondary btn-ghost" href="/recurring-incomes">
                <span className="btn-icon" aria-hidden="true">↻</span>
                {t('recurring-incomes')}
            </Link>
        </div> : null}
        {expensePage ? <div className="expense-mobile-header-actions" aria-label={t('expenseActions')}>
            <Link className="btn btn-lg btn-secondary btn-ghost" href="/recurring-expenses">
                <span className="btn-icon" aria-hidden="true">↻</span>{t('recurring-expenses')}</Link>
        </div> : null}
        {clientPage ? <div className="client-mobile-header-actions" aria-label={t('customerActions')}>
            <button className="btn btn-lg btn-secondary btn-ghost" type="button" data-client-new aria-label={t('newCustomer')}>
                <span className="btn-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="9" cy="7" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M19 8v6M16 11h6"/>
                </svg></span><span className="hidden-sp-down">{t('newCustomer')}</span><span className="hidden-sp-up">{common('new')}</span>
            </button>
        </div> : null}
        {employeePage ? <div className="employee-mobile-header-actions" aria-label={t('employeeActions')}>
            <button className="btn btn-lg btn-secondary btn-ghost" type="button" data-employee-new aria-label={t('newEmployee')}>
                <span className="btn-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="9" cy="7" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M19 8v6M16 11h6"/>
                </svg></span><span className="hidden-sp-down">{t('newEmployee')}</span><span className="hidden-sp-up">{common('new')}</span>
            </button>
        </div> : null}
        {supplierPage ? <div className="supplier-mobile-header-actions" aria-label={t('supplierActions')}>
            <button className="btn btn-lg btn-secondary btn-ghost" type="button" data-supplier-new aria-label={t('newSupplier')}>
                <span className="btn-icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 21V5l6-3 6 3v16H3ZM7 7h1m3 0h1M7 11h1m3 0h1M8 21v-5h3M20 6v6M17 9h6"/>
                </svg></span><span className="hidden-sp-down">{t('newSupplier')}</span><span className="hidden-sp-up">{common('new')}</span>
            </button>
        </div> : null}
        {recurringExpensePage ?
            <div className="recurring-expense-mobile-header-actions" aria-label={t('recurringExpenseActions')}>
                <BackTrigger href="/expenses">{t('expenses')}</BackTrigger>
            </div> : null}
        {recurringIncomePage ?
            <div className="recurring-income-mobile-header-actions" aria-label={t('recurringIncomeActions')}>
                <BackTrigger href="/incomes">
                    {t('incomes')}
                </BackTrigger>
            </div> : null}
        <div className="site-header-actions">
            <Suspense fallback={null}>
                <MainNav/>
                <AccountingYearPicker/>
                <NotificationBell/>
                <UserMenu workspaceName={workspaceName} userName={userName}/>
                <SettingsMenu/>
            </Suspense>
        </div>
    </div>;
}

export default function ShellChrome({slot, userName, workspaceName}: Props) {
    const pathname = usePathname() || '/';
    if (isChromeHiddenPath(pathname)) return null;

    if (slot === 'header') {
        if (isCompactMobileHeaderPath(pathname)) {
            return <>
                <DesktopHeader compactOnMobile workspaceName={workspaceName} userName={userName}/>
                <div className="expense-detail-mobile-nav-only">
                    <div className="nav-actions">
                        <Suspense fallback={null}>
                            <MainNav/>
                        </Suspense>
                    </div>
                </div>
            </>;
        }

        return <DesktopHeader
            ledgerKind={pathname === '/incomes/credits' ? 'credits' : pathname === '/expenses/payments' ? 'payments' : null}
            reportPage={/^\/months\/\d+\/\d+$/.test(pathname)}
            employeePage={pathname === '/employees'}
            clientPage={pathname === '/clients'} supplierPage={pathname === '/suppliers'} productTrackingPage={pathname === '/product-trackings'} companyPage={false}
            importPage={pathname === '/expenses/import'} settingsPage={isSettingsPath(pathname)}
            dashboardPage={pathname === '/'} incomePage={pathname === '/incomes'} expensePage={pathname === '/expenses'}
            recurringExpensePage={pathname === '/recurring-expenses'}
            notificationsPage={pathname === '/notifications'}
            recurringIncomePage={pathname === '/recurring-incomes'} workspaceName={workspaceName} userName={userName}/>;
    }

    if (isFooterHiddenPath(pathname)) return null;

    return <footer className="app-footer">
        <div>Tabularium</div>
        <div className="muted">Tabularium - DM Solutions</div>
    </footer>;
}
