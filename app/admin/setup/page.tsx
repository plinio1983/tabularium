import AuthLanguage from '@/components/AuthLanguage';
import {availableLanguages} from '@/i18n/config';
import {getTranslations} from 'next-intl/server';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { setupFirstAdminAction } from '@/app/admin/actions';

export const dynamic = 'force-dynamic';

export default async function AdminSetupPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('auth');
  const users = await prisma.user.count();
  if (users > 0) redirect('/admin/login');
  const params = (await searchParams) ?? {};
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  return <div className="admin-auth-page">
    <form action={setupFirstAdminAction} className="card form admin-auth-card">
      <h2>{tr('administratorSetup')}</h2>
      <p className="muted">{tr('createADedicatedAdminConsoleAccountWithout')}</p>
      {error ? <div className="inline-modal-error">{tr('enterAnEmailAddressAndAPassword')}</div> : null}
      <AuthLanguage options={availableLanguages()} label={tr('language')} />
      <label>{tr('name')}<input name="name" autoComplete="name" /></label>
      <label>{tr('email')}<input name="email" type="email" autoComplete="email" required /></label>
      <label>{tr('password')}<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
      <div className="actions-row right-actions">
        <button type="submit" className="btn btn-lg btn-primary">{tr('createAdministrator')}</button>
      </div>
    </form>
  </div>;
}
