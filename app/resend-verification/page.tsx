import AuthLanguage from '@/components/AuthLanguage';
import {availableLanguages} from '@/i18n/config';
import {getTranslations} from 'next-intl/server';
import Link from 'next/link';
import { resendVerificationAction } from '@/app/auth/actions';

export const dynamic = 'force-dynamic';

export default async function ResendVerificationPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('auth');
  const params = (await searchParams) ?? {};
  const sent = Boolean(params.sent);
  const email = Array.isArray(params.email) ? params.email[0] : params.email;
  return <div className="admin-auth-page login-page">
    <section className="login-hero-panel" aria-label="Tabularium">
      <div><p className="login-kicker">Tabularium</p><h1>{tr('emailVerification')}</h1><p>{tr('requestANewActivationLink')}</p></div>
    </section>
    <section className="login-form-panel">
      <form action={resendVerificationAction} className="card form admin-auth-card">
        <div className="login-form-heading"><h2>{tr('resendVerificationEmail')}</h2></div>
        {sent ? <div className="form-summary">{tr('ifYourAccountNeedsVerificationYouWill')}</div> : null}
        <AuthLanguage options={availableLanguages()} label={tr('language')} />
        <label>{tr('email')}<input name="email" type="email" autoComplete="email" defaultValue={email || ''} required /></label>
        <div className="actions-row right-actions login-actions">
          <Link data-page-transition="backward" className="btn btn-lg btn-default" href="/login">{tr('backToSignIn')}</Link>
          <button type="submit" className="btn btn-lg btn-primary">{tr('sendLink')}</button>
        </div>
      </form>
    </section>
  </div>;
}

