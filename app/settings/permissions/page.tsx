import Link from 'next/link';
import {requireWorkspaceRole,workspaceManagementRoles} from '@/lib/auth';
import PermissionSection from './PermissionSection';

export default async function PermissionsPage() {
  await requireWorkspaceRole(workspaceManagementRoles, '/settings/permissions');

  return <PermissionSection back="/settings" title="Utenti e permessi" help="Scegli se configurare i permessi o gestire gli utenti del workspace.">
    <nav className="settings-category-hub" aria-label="Utenti e permessi">
      <Link className="card settings-category-link" href="/settings/permissions/profiles">
        <span className="settings-category-link-icon" aria-hidden="true">📋</span>
        <span><strong>Profili</strong><small>Definisci le funzioni e le operazioni consentite per ogni profilo.</small></span>
      </Link>
      <Link className="card settings-category-link" href="/settings/permissions/users">
        <span className="settings-category-link-icon" aria-hidden="true">👥</span>
        <span><strong>Utenti</strong><small>Invita utenti, assegna profili e scegli le società autorizzate.</small></span>
      </Link>
    </nav>
  </PermissionSection>;
}
