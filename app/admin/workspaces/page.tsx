import {getTranslations} from 'next-intl/server';
import BackTrigger from '@/components/BackTrigger';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requireSystemAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function SystemWorkspacesPage() {
  const tr = await getTranslations('auth');
  await requireSystemAdmin('/admin/workspaces');
  const workspaces = await prisma.workspace.findMany({
    include: {
      owner: true,
      members: { include: { user: true } }
    },
    orderBy: { name: 'asc' }
  });

  return <div className="grid admin-page">
    <div className="toolbar-card">
      <div>
        <BackTrigger href="/admin">{tr('admin')}</BackTrigger>
        <h2>{tr('systemWorkspaces')}</h2>
        <p className="muted">{tr('workspacesCreatedByUsersAndTheirOwners')}</p>
      </div>
    </div>

    <div className="card record-list-card record-list-grid">
      <div className="table-scroll"><table className="expenses-table compact-expenses-table"><thead><tr>
        <th>{tr('workspace')}</th>
        <th>{tr('owner3')}</th>
        <th>{tr('members')}</th>
        <th>{tr('actions')}</th>
      </tr></thead><tbody>
        {workspaces.map(workspace => <tr key={workspace.id}>
          <td>{workspace.name}</td>
          <td>{workspace.owner.email}</td>
          <td>{workspace.members.length}</td>
          <td><Link className="btn btn-lg btn-default" href={`/admin/workspaces/${workspace.id}`}>{tr('manage')}</Link></td>
        </tr>)}
      </tbody></table></div>
    </div>
  </div>;
}
