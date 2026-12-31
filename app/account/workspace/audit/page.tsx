import {getTranslations, getLocale} from 'next-intl/server';
import BackTrigger from '@/components/BackTrigger';
import Link from 'next/link';
import { requireWorkspaceRole, workspaceManagementRoles } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export default async function WorkspaceAuditPage() {
  const tr = await getTranslations('settings');
  const locale = await getLocale();
  const actionLabels: Record<string, string> = {
    CREATE: tr('creation'),
    UPDATE: tr('edit'),
    DELETE: tr('deletion'),
    BULK_CREATE: tr('bulkCreation'),
    BULK_UPDATE: tr('bulkEdit'),
    BULK_DELETE: tr('bulkDeletion'),
    REVOKE_SESSIONS: tr('sessionRevocation')
  };
  const current = await requireWorkspaceRole(workspaceManagementRoles, '/account/workspace/audit');
  const entries = await prisma.auditLog.findMany({
    where: { workspaceId: current.workspace.id },
    include: { user: { select: { email: true, name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 200
  });

  return <div className="grid admin-page settings-admin-page workspace-settings-page">
    <div className="toolbar-card">
      <div>
        <h2>{tr('activityLog')}</h2>
        <p className="muted">{tr('last200SensitiveActionsInThisWorkspace')}</p>
      </div>
      <BackTrigger href="/account/workspace">
        {tr('back')}
      </BackTrigger>
      {/*<Link className="btn btn-lg btn-default" href="/account/workspace">↩ Indietro</Link>*/}
    </div>

    <div className="card table-wrap workspace-audit-table">
      <table>
        <thead><tr><th>{tr('date')}</th><th>{tr('user')}</th><th>{tr('action')}</th><th>{tr('item')}</th><th>ID</th></tr></thead>
        <tbody>
          {entries.map(entry => <tr key={entry.id.toString()}>
            <td>{entry.createdAt.toLocaleString(locale)}</td>
            <td>{entry.user.name || entry.user.email}</td>
            <td>{actionLabels[entry.action] || entry.action}</td>
            <td>{entry.entityType}</td>
            <td>{entry.entityId || '—'}</td>
          </tr>)}
          {!entries.length ? <tr><td colSpan={5} className="muted">{tr('noActivityRecorded')}</td></tr> : null}
        </tbody>
      </table>
    </div>
    <section className="workspace-audit-mobile-list" aria-label={tr('activityLog')}>
      {entries.map(entry => <article className="card workspace-audit-mobile-item" key={entry.id.toString()}>
        <div className="workspace-audit-mobile-heading">
          <strong>{actionLabels[entry.action] || entry.action}</strong>
          <time dateTime={entry.createdAt.toISOString()}>{entry.createdAt.toLocaleString(locale)}</time>
        </div>
        <p>{entry.user.name || entry.user.email}</p>
        <dl><div><dt>{tr('item')}</dt><dd>{entry.entityType}</dd></div><div><dt>ID</dt><dd>{entry.entityId || '—'}</dd></div></dl>
      </article>)}
      {!entries.length ? <p className="card muted">{tr('noActivityRecorded')}</p> : null}
    </section>
  </div>;
}
