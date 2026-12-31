import AuthLanguage from '@/components/AuthLanguage';
import {availableLanguages} from '@/i18n/config';
import {getTranslations} from 'next-intl/server';
import Link from 'next/link';
import { forgotPasswordAction } from '@/app/auth/actions';

export const dynamic = 'force-dynamic';

export default async function ForgotPasswordPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('auth');
  const params = await searchParams;
  const sent = Boolean(params?.sent);
  const admin = params?.area === 'admin';
  return <div className="admin-auth-page login-page">
    <section className="login-hero-panel" aria-label="Tabularium">
      <div><p className="login-kicker">Tabularium</p><h1>{tr('recoverYourAccount')}</h1><p>{tr('getASingleUseLinkToSet')}</p></div>
    </section>
    <section className="login-form-panel">
      <form action={forgotPasswordAction} className="card form admin-auth-card">
        {admin && <input type="hidden" name="area" value="admin" />}
        <div className="login-form-heading"><p className="login-kicker">{tr('security')}</p><h2>{tr('forgottenPassword')}</h2></div>
        {sent ? <div className="form-summary">{tr('ifThisEmailAddressBelongsToAn')}</div> : null}
        <AuthLanguage options={availableLanguages()} label={tr('language')} />
        <label>{tr('email')}<input name="email" type="email" autoComplete="email" required /></label>
        <div className="actions-row right-actions login-actions">
          <Link data-page-transition="backward" className="btn btn-lg btn-default" href={admin ? "/admin/login" : "/login"}>{tr('backToSignIn')}</Link>
          <button type="submit" className="btn btn-lg btn-primary">{tr('sendLink')}</button>
        </div>
      </form>
    </section>
  </div>;
}

