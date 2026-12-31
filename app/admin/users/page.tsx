import {availableLanguages, languages, defaultLanguage} from '@/i18n/config';
import {getTranslations} from 'next-intl/server';
import BackTrigger from '@/components/BackTrigger';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requireSystemAdmin } from '@/lib/auth';
import UserTypeFields from './UserTypeFields';
import { systemCreateUserAction, systemToggleUserAction } from '@/app/admin/actions';

export const dynamic = 'force-dynamic';

export default async function SystemUsersPage({searchParams}: {searchParams: Promise<{error?:string}>}) {
  const tr = await getTranslations('auth');
  const {error} = await searchParams;
  const options = availableLanguages();
  const roles = {OWNER: tr('owner2'), ADMIN: tr('admin'), ACCOUNTANT: tr('accountant'), VIEWER: tr('viewer')};
  const current = await requireSystemAdmin('/admin/users');
  const users = await prisma.user.findMany({
    include: {
      ownedWorkspaces: true,
      memberships: { include: { workspace: true, accessProfile: true } }
    },
    orderBy: { email: 'asc' }
  });

  return <div className="grid admin-page">
    <div className="toolbar-card">
      <div>
        <BackTrigger href="/admin">{tr('admin')}</BackTrigger>
        <h2>{tr('systemUsers')}</h2>
        <p className="muted">{tr('globalViewForAdministratorsOnly')}</p>
      </div>
    </div>

    {error && <div role="alert" className="inline-modal-error">{error === 'workspace'
      ? tr('useAnAccountWithoutAWorkspaceFor')
      : error === 'exists' ? tr('emailAlreadyRegistered') : tr('checkTheDetailsYouEntered')}</div>}
    <form action={systemCreateUserAction} className="card form">
      <h3>{tr('createUser')}</h3>
      <label>{tr('name')}<input name="name" /></label>
      <label>{tr('email')}<input name="email" type="email" required /></label>
      <label>{tr('temporaryPassword')}<input name="password" type="password" minLength={10} required /></label>
      {options.length > 1 && <label>{tr('language')}
        <select name="language" defaultValue={defaultLanguage}>
          {options.map(code => <option key={code} value={code} lang={code}>{languages[code].flag} {languages[code].name}</option>)}
        </select>
      </label>}
      <UserTypeFields adminLabel={tr('systemAdministrator')} adminHint={tr('adminConsoleAccessOnlyNoLinkedWorkspace')}
        workspaceLabel={tr('workspaceName')} placeholder={tr('userWorkspace')} />
      <div className="actions-row right-actions full">
        <button type="submit" className="btn btn-lg btn-primary">{tr('createUser')}</button>
      </div>
    </form>

    <div className="card record-list-card record-list-grid">
      <div className="table-scroll"><table className="expenses-table compact-expenses-table"><thead><tr>
        <th>{tr('email')}</th>
        <th>{tr('name')}</th>
        <th>{tr('status')}</th>
        <th>{tr('systemAdmin')}</th>
        <th>{tr('ownedWorkspace')}</th>
        <th>{tr('workspacePermissions')}</th>
        <th>{tr('actions')}</th>
      </tr></thead><tbody>
        {users.map(user => <tr key={user.id}>
          <td>{user.email}</td>
          <td>{user.name ?? '-'}</td>
          <td>{user.isActive ? tr('active') : tr('disabled')}</td>
          <td>{user.isSystemAdmin ? tr('yes') : tr('no')}</td>
          <td>{user.ownedWorkspaces.length ? user.ownedWorkspaces.map(workspace => <div key={workspace.id}><Link href={`/admin/workspaces/${workspace.id}`}>{workspace.name}</Link></div>) : '-'}</td>
          <td>{user.memberships.length ? user.memberships.map(membership => <div key={membership.id}><Link href={`/admin/workspaces/${membership.workspaceId}`}>{membership.workspace.name}</Link> · {membership.accessProfile?.name ?? roles[membership.role]}</div>) : '-'}</td>
          <td className="actions-row">
            <form action={systemToggleUserAction}>
              <input type="hidden" name="userId" value={user.id} />
              <button className="btn btn-lg btn-default" name="action" value={user.isActive ? 'deactivate' : 'activate'} type="submit" disabled={user.id === current.user.id}>{user.isActive ? tr('deactivate') : tr('activate')}</button>
            </form>
            {!user.isSystemAdmin && (user.memberships.length > 0 || user.ownedWorkspaces.length > 0)
              ? <span className="muted">{tr('workspaceAccount')}</span>
              : <form action={systemToggleUserAction}>
              <input type="hidden" name="userId" value={user.id} />
              <button className="btn btn-lg btn-default" name="action" value={user.isSystemAdmin ? 'system_admin_off' : 'system_admin_on'} type="submit" disabled={user.id === current.user.id}>{user.isSystemAdmin ? tr('removeAdminRights') : tr('makeAdmin')}</button>
            </form>}
          </td>
        </tr>)}
      </tbody></table></div>
    </div>
  </div>;
}
