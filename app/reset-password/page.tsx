import AuthLanguage from '@/components/AuthLanguage';
import {availableLanguages} from '@/i18n/config';
import {getTranslations} from 'next-intl/server';
import Link from 'next/link';
import { resetPasswordAction } from '@/app/auth/actions';

export const dynamic = 'force-dynamic';

export default async function ResetPasswordPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('auth');
  const params = (await searchParams) ?? {};
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  return <div className="admin-auth-page login-page">
    <section className="login-hero-panel" aria-label="Tabularium">
      <div><p className="login-kicker">Tabularium</p><h1>{tr('newPassword')}</h1><p>{tr('chooseANewPasswordForYourAccount')}</p></div>
    </section>
    <section className="login-form-panel">
      <form action={resetPasswordAction} className="card form admin-auth-card">
        <div className="login-form-heading"><h2>{tr('resetPassword')}</h2></div>
        {error === 'expired' ? <div className="inline-modal-error">{tr('thisLinkIsInvalidHasExpiredOr')}</div> : null}
        {error === 'invalid' ? <div className="inline-modal-error">{tr('passwordsMustMatchAndBeAtLeast')}</div> : null}
        <input type="hidden" name="token" value={token || ''} />
        <AuthLanguage options={availableLanguages()} label={tr('language')} />
        <label>{tr('newPassword')}<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
        <label>{tr('confirmPassword')}<input name="passwordConfirmation" type="password" autoComplete="new-password" minLength={10} required /></label>
        <div className="actions-row right-actions login-actions">
          <Link data-page-transition="backward" className="btn btn-lg btn-default" href="/login">{tr('cancel')}</Link>
          <button type="submit" className="btn btn-lg btn-primary" disabled={!token}>{tr('savePassword')}</button>
        </div>
      </form>
    </section>
  </div>;
}

