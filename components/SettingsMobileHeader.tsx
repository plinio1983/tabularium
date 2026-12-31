'use client';

import {useTranslations} from 'next-intl';

import BackTrigger from '@/components/BackTrigger';
import {usePathname, useSearchParams} from 'next/navigation';
import InfoHint from '@/components/InfoHint';

type Label = keyof typeof import('@/messages/it/navigation.json');
const pages: Record<string, {title: Label; back: string; help: Label}> = {
    '/settings': {title: 'settings', back: '/', help: 'settingsHelp'},
    '/settings/permissions': {title:'permissions', back:'/settings', help:'permissionsHelp'},
    '/settings/permissions/profiles': {title:'profiles', back:'/settings/permissions', help:'profilesHelp'},
    '/settings/permissions/users': {title:'users', back:'/settings/permissions', help:'usersHelp'},
    '/settings/account': {title: 'account', back: '/settings', help: 'accountHelp'},
    '/settings/account/password': {title: 'password', back: '/settings/account', help: 'passwordHelp'},
    '/account/workspace': {title: 'workspace', back: '/settings', help: 'workspaceHelp'},
    '/account/workspace/audit': {title: 'audit', back: '/account/workspace', help: 'auditHelp'},
    '/settings/company': {title: 'company', back: '/', help: 'companyHelp'},
    '/settings/company-settings': {title: 'companies', back: '/settings', help: 'companiesHelp'},
    '/settings/categories': {title: 'categories', back: '/settings', help: 'categoriesHelp'},
    '/settings/categories/expenses': {title: 'expenseCategories', back: '/settings/categories', help: 'expenseCategoriesHelp'},
    '/settings/categories/incomes': {title: 'channels', back: '/settings/categories', help: 'channelsHelp'},
    '/settings/payment-credit': {title: 'methodsAndBanks', back: '/settings', help: 'methodsAndBanksHelp'},
    '/settings/tax-authorities': {title: 'tax', back: '/settings', help: 'taxHelp'}
};

const sections: Record<string, Label> = {
    banks: 'banks',
    methods: 'methods',
    register: 'register',
    routing: 'routing'
};

export function isSettingsPath(pathname: string) {
    return Object.hasOwn(pages, pathname);
}

export default function SettingsMobileHeader() {
    const t = useTranslations('navigation');
    const common = useTranslations('common');
    const pathname = usePathname() || '/settings';
    const params = useSearchParams();
    const page = pages[pathname];
    if (!page) return null;
    const requestedSection = params.get('section') || '';
    const section = pathname === '/settings/payment-credit' && Object.hasOwn(sections, requestedSection)
        ? sections[requestedSection] : undefined;
    const title = t(section || page.title);
    const back = section ? '/settings/payment-credit' : page.back;

    return <div className="settings-mobile-header-actions" aria-label={t('settings')}>
        <BackTrigger href={back} replace aria-label={back === '/' ? t('dashboardBack') : common('back')} title={common('back')}/>
        <div className="info-title-row settings-mobile-title">
            <h2>{title}</h2>
            <InfoHint compactOnly title={title}>{t(page.help)}</InfoHint>
        </div>
        {pathname === '/settings/company-settings' ? <button className="btn btn-lg btn-primary btn-icon-only" type="button" data-company-new aria-label={t('newCompany')} title={t('newCompany')}><span className="btn-icon btn-icon-add" aria-hidden="true">＋</span></button> : null}
    </div>;
}
