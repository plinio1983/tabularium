import {getTranslations} from 'next-intl/server';
import Link from 'next/link';
import {requireWorkspace} from '@/lib/auth';
import NotificationsPageClient from '@/components/NotificationsPageClient';

export const dynamic = 'force-dynamic';

export default async function NotificationsPage() {
  await requireWorkspace('/notifications');
  const t = await getTranslations('navigation');
  return <div className="grid notifications-page">
    <div className="toolbar-card notifications-toolbar">
      <div><h2>{t('notifications')}</h2><p className="muted">{t('noticeIntro')}</p></div>
      <Link data-page-transition="backward" className="btn btn-lg btn-default notifications-dashboard-link" href="/">{t('dashboardBack')}</Link>
    </div>
    <NotificationsPageClient />
  </div>;
}
