import AuthLanguage from '@/components/AuthLanguage';
import {availableLanguages} from '@/i18n/config';
import {getTranslations} from 'next-intl/server';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requireSystemAdmin } from '@/lib/auth';
import { adminLogoutAction } from '@/app/admin/actions';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const tr = await getTranslations('auth');
  const current = await requireSystemAdmin('/admin');
  const [users, workspaces] = await Promise.all([
    prisma.user.count(),
    prisma.workspace.count()
  ]);

  return <div className="grid admin-page">
    <div className="toolbar-card">
      <div>
        <h2>{tr('administration')}</h2>
        <p className="muted">{tr('globalAreaForSystemAdministratorsOnly')}</p>
      </div>
      <AuthLanguage options={availableLanguages()} label={tr('language')} admin />
      <form action={adminLogoutAction}>
        <button className="btn btn-lg btn-default" type="submit">{tr('signOut')}</button>
      </form>
    </div>

    <div className="card">
      <h3>{tr('systemConsole')}</h3>
      <p className="muted">{tr('user2')} {current.user.email}</p>
      <p className="muted">{tr('registeredUsers')} {users}</p>
      <p className="muted">{tr('workspaces')} {workspaces}</p>
      <div className="actions-row">
        <Link className="btn btn-lg btn-primary" href="/admin/users">{tr('users')}</Link>
        <Link className="btn btn-lg btn-default" href="/admin/workspaces">{tr('workspace')}</Link>
      </div>
    </div>
  </div>;
}
