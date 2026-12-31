import {getTranslations} from 'next-intl/server';
import InfoHint from '@/components/InfoHint';
import Link from 'next/link';
import DetailBackButton from '@/components/DetailBackButton';
import {requireWorkspace, canManageUsers} from '@/lib/auth';

const settingsSections = [
    {
        href: '/settings/account',
        label: 'account',
        description: 'accountHelp',
        icon: '👤'
    },
    {
        href: '/account/workspace',
        label: 'workspace',
        description: 'workspaceHelp',
        icon: '▦'
    },
    {
        href: '/settings/permissions',
        label: 'permissions',
        description: 'permissionsSummary',
        icon: '👥'
    },
    {
        href: '/account/workspace/audit',
        label: 'audit',
        description: 'auditSummary',
        icon: '☷'
    },
    {
        href: '/settings/company-settings',
        label: 'companies',
        description: 'companiesSummary',
        icon: '🏢'
    },
    {
        href: '/settings/categories',
        label: 'categories',
        description: 'categoriesSummary',
        icon: '🏷'
    },
    {
        href: '/settings/payment-credit',
        label: 'methodsAndBanks',
        description: 'methodsAndBanksHelp',
        icon: '💳'
    },
    {
        href: '/settings/tax-authorities',
        label: 'tax',
        description: 'taxSummary',
        icon: '🏛'
    }
] as const;

export default async function SettingsPage() {
    const t = await getTranslations('navigation');
    const current = await requireWorkspace('/settings');

    return <div className="grid admin-page settings-admin-page settings-hub-page">
        <div className="toolbar-card">
            <div>
                <div className="info-title-row"><h2>{t('settings')}</h2><InfoHint compactOnly title={t('settings')}>{t('settingsHelp')}</InfoHint></div><p className="muted info-hint-desktop-text">{t('settingsHelp')}</p>
            </div>
            <div className="settings-hub-toolbar-actions">
                <DetailBackButton href="/"/>
            </div>
        </div>

        <nav className="settings-category-hub settings-main-hub" aria-label={t('sections')}>
            {settingsSections.filter(section => section.href !== '/settings/permissions' || canManageUsers(current.membership.role)).map(section =>
                <Link className="card settings-category-link" href={section.href} key={section.href}>
                    <span className="settings-category-link-icon" aria-hidden="true">{section.icon}</span>
                    <span className="settings-main-link-copy">
          <strong>{t(section.label)}</strong>
          <small>{t(section.description)}</small>
        </span>
                    <span className="settings-main-link-arrow" aria-hidden="true">›</span>
                </Link>)}
        </nav>

    </div>;
}
