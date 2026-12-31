import AuthLanguage from '@/components/AuthLanguage';
import {availableLanguages} from '@/i18n/config';
import {getTranslations} from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentSession } from '@/lib/auth';
import { registerAction } from '@/app/admin/actions';

export const dynamic = 'force-dynamic';

export default async function RegisterPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('auth');
  const current = await getCurrentSession();
  if (current) redirect('/');
  const params = (await searchParams) ?? {};
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  return <div className="admin-auth-page register-page">
    <section className="login-hero-panel register-hero-panel" aria-label="Tabularium">
      <div>
        <p className="login-kicker">Tabularium</p>
        <h1>{tr('newWorkspace')}</h1>
        <p>{tr('createYourAccountAndSetUpYour')}</p>
      </div>
    </section>
    <section className="login-form-panel register-form-panel">
      <form action={registerAction} className="card form admin-auth-card">
        <div className="login-form-heading">
          <p className="login-kicker">{tr('registration')}</p>
          <h2>{tr('createAccount')}</h2>
          <p className="muted">{tr('setUpYourUserAccountAndPersonal')}</p>
        </div>
        {error === 'exists' ? <div className="inline-modal-error">{tr('anAccountWithThisEmailAddressAlready')}</div> : null}
        {error === 'invalid' ? <div className="inline-modal-error">{tr('enterAnEmailAddressAndAPassword')}</div> : null}
        {error === 'google_config' ? <div className="inline-modal-error">{tr('googleSignInIsNotConfigured')}</div> : null}
        {error === 'google' || error === 'google_state' ? <div className="inline-modal-error">{tr('googleRegistrationFailed')}</div> : null}
        {error === 'rate_limited' ? <div className="inline-modal-error">{tr('tooManyAttemptsWait15MinutesAnd')}</div> : null}
        <div className="register-fields-grid">
          <AuthLanguage options={availableLanguages()} label={tr('language')} />
          <label>{tr('name')}<input name="name" autoComplete="name" /></label>
          <label>{tr('email')}<input name="email" type="email" autoComplete="email" required /></label>
          <label>{tr('password')}<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
          <label>{tr('workspaceName')}<input name="workspaceName" placeholder={tr('myWorkspace')} /></label>
        </div>
        <a className="btn btn-lg btn-default full login-google-button" href="/api/auth/google?next=/register/success">{tr('signUpWithGoogle')}</a>
        <div className="actions-row right-actions login-actions">
          <Link className="btn btn-lg btn-default" href="/login">{tr('iAlreadyHaveAnAccount')}</Link>
          <button type="submit" className="btn btn-lg btn-primary">{tr('signUp')}</button>
        </div>
      </form>
    </section>
  </div>;
}
