import AuthLanguage from '@/components/AuthLanguage';
import {availableLanguages} from '@/i18n/config';
import {getTranslations} from 'next-intl/server';
import {loginDestination} from '@/lib/session-area';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getAdminSession } from '@/lib/auth';
import { adminLoginAction } from '@/app/admin/actions';

export const dynamic = 'force-dynamic';

export default async function AdminLoginPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('auth');
  const users = await prisma.user.count();
  if (users === 0) redirect('/admin/setup');

  const current = await getAdminSession();
  const params = (await searchParams) ?? {};
  const next = Array.isArray(params.next) ? params.next[0] : params.next;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  const safeNext = loginDestination(next, 'admin');
  if (current?.user.isSystemAdmin) redirect(safeNext);

  return <div className="admin-auth-page admin-login-page">
    <aside className="admin-login-brand-panel" aria-label="Tabularium Admin">
      <div className="admin-login-brand">
        <span className="admin-login-mark" aria-hidden="true">T</span>
        <span>Tabularium</span>
      </div>
      <div className="admin-login-brand-content">
        <span className="admin-login-environment"><span aria-hidden="true" /> System Admin</span>
        <h1>{tr('centralAdministration')}<br />{tr('restrictedAccess')}</h1>
        <p>{tr('manageUsersWorkspacesAndGlobalSettingsIn')}</p>
      </div>
      <p className="admin-login-brand-footer">{tr('administrationAuthorisedAccessOnly')}</p>
    </aside>

    <section className="admin-login-form-panel">
      <form action={adminLoginAction} className="form admin-login-card">
        <div className="admin-login-card-heading">
          <span className="admin-login-lock" aria-hidden="true">⌁</span>
          <div>
            <p className="admin-login-kicker">{tr('adminConsole')}</p>
            <h2>{tr('welcomeBack')}</h2>
            <p>{tr('enterYourSystemAdministratorCredentials')}</p>
          </div>
        </div>

        {params.passwordReset === '1' && <div role="status" className="form-summary">{tr('passwordUpdatedYouCanNowSignIn2')}</div>}
        {error && <div role="alert" className="inline-modal-error admin-login-error">
          {error === 'forbidden' ? <><strong>{tr('accessDenied')}</strong> {tr('theCurrentUserDoesNotHaveAdministrator')}</>
            : error === 'rate_limited' ? <><strong>{tr('tooManyAttempts')}</strong> {tr('tryAgain15MinutesAfterTheFifth')}</>
            : error === 'email_unverified' ? <><strong>{tr('emailNotVerified')}</strong> {tr('verifyYourEmailAddressBeforeSigningIn2')}</>
            : <><strong>{tr('signInFailed')}</strong> {tr('checkYourEmailAddressAndPassword')}</>}
        </div>}

        <input type="hidden" name="next" value={safeNext} />

        <div className="admin-login-fields">
          <AuthLanguage options={availableLanguages()} label={tr('language')} />
          <label>
            <span>{tr('administratorEmail')}</span>
            <input name="email" type="email" autoComplete="email" placeholder={tr('nameCompanyCom')} autoFocus required />
          </label>
          <AuthLanguage options={availableLanguages()} label={tr('language')} />
          <label>
            <span>{tr('password')}</span>
            <input name="password" type="password" autoComplete="current-password" placeholder={tr('enterYourPassword')} required />
          </label>
        </div>

        <a href="/forgot-password?area=admin" className="muted">{tr('forgotYourPassword')}</a>
        <button type="submit" className="btn btn-lg btn-primary admin-login-submit">
          {tr('signInToTheConsole')} <span className="btn-icon" aria-hidden="true">→</span>
        </button>
        <p className="admin-login-security-note"><span aria-hidden="true">●</span> {tr('secureConnectionAndEncryptedSession')}</p>
      </form>
    </section>
  </div>;
}
