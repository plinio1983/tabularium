import InfoHint from '@/components/InfoHint';
import Link from 'next/link';
import DetailBackButton from '@/components/DetailBackButton';
import {requireWorkspace, canManageUsers} from '@/lib/auth';

const settingsSections = [
    {
        href: '/settings/account',
        label: 'Account',
        description: 'Gestisci profilo, credenziali e sessioni attive.',
        icon: '👤'
    },
    {
        href: '/account/workspace',
        label: 'Workspace',
        description: 'Cambia workspace e gestisci gli inviti ricevuti.',
        icon: '▦'
    },
    {
        href: '/settings/permissions',
        label: 'Utenti e permessi',
        description: 'Crea profili, abilita le funzioni e assegna le società.',
        icon: '👥'
    },
    {
        href: '/account/workspace/audit',
        label: 'Registro attività',
        description: 'Consulta le operazioni effettuate dagli utenti.',
        icon: '☷'
    },
    {
        href: '/settings/company-settings',
        label: 'Società',
        description: 'Crea e gestisci le società contabili del workspace.',
        icon: '🏢'
    },
    {
        href: '/settings/categories',
        label: 'Categorie',
        description: 'Configura categorie di spesa e canali di vendita.',
        icon: '🏷'
    },
    {
        href: '/settings/payment-credit',
        label: 'Pagamento e accredito',
        description: 'Gestisci banche, metodi di pagamento e instradamenti.',
        icon: '💳'
    },
    {
        href: '/settings/tax-authorities',
        label: 'Enti fiscali',
        description: 'Configura i beneficiari usati per imposte e contributi.',
        icon: '🏛'
    }
] as const;

export default async function SettingsPage() {
    const current = await requireWorkspace('/settings');

    return <div className="grid admin-page settings-admin-page settings-hub-page">
        <div className="toolbar-card">
            <div>
                <div className="info-title-row"><h2>Impostazioni</h2><InfoHint compactOnly title="Impostazioni">Gestisci account, workspace e configurazioni contabili.</InfoHint></div><p className="muted info-hint-desktop-text">Gestisci account, workspace e configurazioni contabili.</p>
            </div>
            <div className="settings-hub-toolbar-actions">
                <DetailBackButton href="/"/>
            </div>
        </div>

        <nav className="settings-category-hub settings-main-hub" aria-label="Sezioni impostazioni">
            {settingsSections.filter(section => section.href !== '/settings/permissions' || canManageUsers(current.membership.role)).map(section =>
                <Link className="card settings-category-link" href={section.href} key={section.href}>
                    <span className="settings-category-link-icon" aria-hidden="true">{section.icon}</span>
                    <span className="settings-main-link-copy">
          <strong>{section.label}</strong>
          <small>{section.description}</small>
        </span>
                    <span className="settings-main-link-arrow" aria-hidden="true">›</span>
                </Link>)}
        </nav>

    </div>;
}
