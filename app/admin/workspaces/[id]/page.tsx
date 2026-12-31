import {getTranslations} from 'next-intl/server';
import BackTrigger from '@/components/BackTrigger';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireSystemAdmin } from '@/lib/auth';
import { systemAssignWorkspacePermissionAction } from '@/app/admin/actions';

export const dynamic = 'force-dynamic';

export default async function SystemWorkspaceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const tr = await getTranslations('auth');
  const roles = [
    ['ADMIN', tr('admin')],
    ['ACCOUNTANT', tr('accountant')],
    ['VIEWER', tr('viewer')]
  ];
  await requireSystemAdmin('/admin/workspaces');
  const { id } = await params;
  const workspaceId = Number(id);
  const [workspace, users] = await Promise.all([
    prisma.workspace.findUnique({
      where: { id: workspaceId },
      include: {
        owner: true,
        members: { include: { user: true, accessProfile: true }, orderBy: { role: 'asc' } }
      }
    }),
    prisma.user.findMany({ where: { isActive: true, isSystemAdmin:false }, orderBy: { email: 'asc' } })
  ]);
  if (!workspace) notFound();

  const memberUserIds = new Set(workspace.members.map(member => member.userId));
  const availableUsers = users.filter(user => !memberUserIds.has(user.id));

  return <div className="grid admin-page">
    <div className="toolbar-card">
      <div>
        <BackTrigger href="/admin/workspaces">{tr('workspace')}</BackTrigger>
        <h2>{workspace.name}</h2>
        <p className="muted">{tr('owner')} {workspace.owner.email}</p>
      </div>
    </div>

    <form action={systemAssignWorkspacePermissionAction} className="card form">
      <h3>{tr('grantAccess')}</h3>
      <input type="hidden" name="workspaceId" value={workspace.id} />
      <label>{tr('user')}<select name="userId" required>
        <option value="">{tr('selectAUser')}</option>
        {availableUsers.map(user => <option key={user.id} value={user.id}>{user.email}</option>)}
      </select></label>
      <label>{tr('role')}<select name="role" defaultValue="VIEWER">
        {roles.map(([role, label]) => <option key={role} value={role}>{label}</option>)}
      </select></label>
      <div className="actions-row right-actions full">
        <button className="btn btn-lg btn-primary" name="action" value="assign" type="submit">{tr('assign')}</button>
      </div>
    </form>

    <div className="card record-list-card record-list-grid">
      <div className="list-heading">
        <h3>{tr('members')}</h3>
        <p className="muted">{tr('resultsShown')} {workspace.members.length}</p>
      </div>
      <div className="table-scroll"><table className="expenses-table compact-expenses-table"><thead><tr>
        <th>{tr('email')}</th>
        <th>{tr('name')}</th>
        <th>{tr('role')}</th>
        <th>{tr('actions')}</th>
      </tr></thead><tbody>
        {workspace.members.map(member => <tr key={member.id}>
          <td>{member.user.email}</td>
          <td>{member.user.name ?? '-'}</td>
          <td>
            <form id={`system-member-${member.id}`} action={systemAssignWorkspacePermissionAction}>
              <input type="hidden" name="workspaceId" value={workspace.id} />
              <input type="hidden" name="userId" value={member.userId} />
              {member.userId === workspace.ownerId ? tr('owner2') : member.accessProfile ? <span>{tr('profile')} {member.accessProfile.name}</span> : <select name="role" defaultValue={member.role}>
                {roles.map(([role, label]) => <option key={role} value={role}>{label}</option>)}
              </select>}
            </form>
          </td>
          <td className="actions-row">
            <button form={`system-member-${member.id}`} className="btn btn-lg btn-default" name="action" value="assign" type="submit" disabled={!!member.accessProfile || member.userId === workspace.ownerId || member.user.isSystemAdmin}>{tr('save')}</button>
            <button form={`system-member-${member.id}`} className="btn btn-lg btn-default" name="action" value="remove" type="submit" disabled={member.userId === workspace.ownerId}>{tr('remove')}</button>
          </td>
        </tr>)}
      </tbody></table></div>
    </div>
  </div>;
}
