import AuthLanguage from '@/components/AuthLanguage';
import {availableLanguages} from '@/i18n/config';
import {getTranslations} from 'next-intl/server';
import {loginDestination} from '@/lib/session-area';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentSession } from '@/lib/auth';
import { loginAction } from '@/app/admin/actions';
import ClearPersistedFilters from '@/components/ClearPersistedFilters';

export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('auth');
  const current = await getCurrentSession();
  const params = (await searchParams) ?? {};
  const next = Array.isArray(params.next) ? params.next[0] : params.next;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  const email = Array.isArray(params.email) ? params.email[0] : params.email;
  const passwordReset = Array.isArray(params.passwordReset) ? params.passwordReset[0] : params.passwordReset;
  if (current) redirect(loginDestination(next, 'app'));

  return <div className="admin-auth-page login-page">
    <ClearPersistedFilters />
    <section className="login-hero-panel" aria-label="Tabularium">
      <div>
        <p className="login-kicker">Tabularium</p>
        <h1>{tr('membersOnly')}</h1>
        <p>{tr('signInToYourWorkspace')}</p>
      </div>
    </section>
    <section className="login-form-panel">
      <form action={loginAction} className="card form admin-auth-card">
        <div className="login-form-heading">
          <p className="login-kicker">{tr('signIn')}</p>
          <h2>{tr('signInToTabularium')}</h2>
          <p className="muted">{tr('useYourAccountCredentials')}</p>
        </div>
        {error === 'forbidden' && <div className="inline-modal-error">{tr('thisAccountIsForThe')} <a href="/admin/login">{tr('adminConsoleOnly')}</a>.</div>}
        {error === 'google_config' ? <div className="inline-modal-error">{tr('googleSignInIsNotConfigured')}</div> : null}
        {error === 'google' || error === 'google_state' ? <div className="inline-modal-error">{tr('googleSignInFailed')}</div> : null}
        {error === 'rate_limited' ? <div className="inline-modal-error">{tr('tooManyAttemptsWait15MinutesAnd')}</div> : null}
        {error === 'email_unverified' ? <div className="inline-modal-error">{tr('verifyYourEmailAddressBeforeSigningIn')} <Link href={`/resend-verification?email=${encodeURIComponent(email || '')}`}>{tr('sendANewLink')}</Link>.</div> : null}
        {error === 'verification_invalid' ? <div className="inline-modal-error">{tr('thisVerificationLinkIsInvalidHasExpired')}</div> : null}
        {passwordReset ? <div className="form-summary">{tr('passwordUpdatedYouCanNowSignIn')}</div> : null}
        {error && !['forbidden', 'rate_limited', 'email_unverified', 'verification_invalid'].includes(String(error)) && !String(error).startsWith('google') ? <div className="inline-modal-error">{tr('invalidCredentials')}</div> : null}
        <input type="hidden" name="next" value={loginDestination(next, 'app')} />
        <AuthLanguage options={availableLanguages()} label={tr('language')} />
        <label>{tr('email')}<input name="email" type="email" autoComplete="email" required /></label>
        <label>{tr('password')}<input name="password" type="password" autoComplete="current-password" required /></label>
        <Link href="/forgot-password" className="muted">{tr('forgotYourPassword')}</Link>
        <a className="btn btn-lg btn-default full login-google-button" href={`/api/auth/google?next=${encodeURIComponent(loginDestination(next, 'app'))}`}>{tr('signInWithGoogle')}</a>
        <div className="actions-row right-actions login-actions">
          <Link className="btn btn-lg btn-default" href="/register">{tr('signUp')}</Link>
          <button type="submit" className="btn btn-lg btn-primary">{tr('signIn2')}</button>
        </div>
      </form>
    </section>
  </div>;
}
