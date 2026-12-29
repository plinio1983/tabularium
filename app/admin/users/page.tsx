import BackTrigger from '@/components/BackTrigger';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requireSystemAdmin } from '@/lib/auth';
import UserTypeFields from './UserTypeFields';
import { systemCreateUserAction, systemToggleUserAction } from '@/app/admin/actions';

export const dynamic = 'force-dynamic';

export default async function SystemUsersPage({searchParams}: {searchParams: Promise<{error?:string}>}) {
  const {error} = await searchParams;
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
        <BackTrigger href="/admin">Admin</BackTrigger>
        <h2>Utenti sistema</h2>
        <p className="muted">Vista globale riservata agli amministratori.</p>
      </div>
    </div>

    {error && <div role="alert" className="inline-modal-error">{error === 'workspace'
      ? 'Per la console utilizza un account senza workspace.'
      : error === 'exists' ? 'Email già registrata.' : 'Controlla i dati inseriti.'}</div>}
    <form action={systemCreateUserAction} className="card form">
      <h3>Crea utente</h3>
      <label>Nome<input name="name" /></label>
      <label>Email<input name="email" type="email" required /></label>
      <label>Password temporanea<input name="password" type="password" minLength={10} required /></label>
      <UserTypeFields />
      <div className="actions-row right-actions full">
        <button type="submit" className="btn btn-lg btn-primary">Crea utente</button>
      </div>
    </form>

    <div className="card record-list-card record-list-grid">
      <div className="table-scroll"><table className="expenses-table compact-expenses-table"><thead><tr>
        <th>Email</th>
        <th>Nome</th>
        <th>Stato</th>
        <th>System admin</th>
        <th>Workspace proprietario</th>
        <th>Permessi workspace</th>
        <th>Azioni</th>
      </tr></thead><tbody>
        {users.map(user => <tr key={user.id}>
          <td>{user.email}</td>
          <td>{user.name ?? '-'}</td>
          <td>{user.isActive ? 'Attivo' : 'Disattivato'}</td>
          <td>{user.isSystemAdmin ? 'Si' : 'No'}</td>
          <td>{user.ownedWorkspaces.length ? user.ownedWorkspaces.map(workspace => <div key={workspace.id}><Link href={`/admin/workspaces/${workspace.id}`}>{workspace.name}</Link></div>) : '-'}</td>
          <td>{user.memberships.length ? user.memberships.map(membership => <div key={membership.id}><Link href={`/admin/workspaces/${membership.workspaceId}`}>{membership.workspace.name}</Link> · {membership.accessProfile?.name ?? membership.role}</div>) : '-'}</td>
          <td className="actions-row">
            <form action={systemToggleUserAction}>
              <input type="hidden" name="userId" value={user.id} />
              <button className="btn btn-lg btn-default" name="action" value={user.isActive ? 'deactivate' : 'activate'} type="submit" disabled={user.id === current.user.id}>{user.isActive ? 'Disattiva' : 'Attiva'}</button>
            </form>
            {!user.isSystemAdmin && (user.memberships.length > 0 || user.ownedWorkspaces.length > 0)
              ? <span className="muted">Account operativo</span>
              : <form action={systemToggleUserAction}>
              <input type="hidden" name="userId" value={user.id} />
              <button className="btn btn-lg btn-default" name="action" value={user.isSystemAdmin ? 'system_admin_off' : 'system_admin_on'} type="submit" disabled={user.id === current.user.id}>{user.isSystemAdmin ? 'Rimuovi admin' : 'Rendi admin'}</button>
            </form>}
          </td>
        </tr>)}
      </tbody></table></div>
    </div>
  </div>;
}
