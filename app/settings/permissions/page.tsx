import {getTranslations} from 'next-intl/server';
import Link from 'next/link';
import {requireWorkspaceRole,workspaceManagementRoles} from '@/lib/auth';
import PermissionSection from './PermissionSection';

export default async function PermissionsPage() {
  const tr = await getTranslations('settings');
  await requireWorkspaceRole(workspaceManagementRoles, '/settings/permissions');

  return <PermissionSection back="/settings" title={tr('usersAndPermissions')} help={tr('permissionsHelp')}>
    <nav className="settings-category-hub" aria-label={tr('usersAndPermissions')}>
      <Link className="card settings-category-link" href="/settings/permissions/profiles">
        <span className="settings-category-link-icon" aria-hidden="true">📋</span>
        <span><strong>{tr('profiles')}</strong><small>{tr('defineWhichFeaturesAndActionsEachProfile')}</small></span>
      </Link>
      <Link className="card settings-category-link" href="/settings/permissions/users">
        <span className="settings-category-link-icon" aria-hidden="true">👥</span>
        <span><strong>{tr('users')}</strong><small>{tr('inviteUsersAssignProfilesAndChooseAuthorised')}</small></span>
      </Link>
    </nav>
  </PermissionSection>;
}
