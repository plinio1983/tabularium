import {getTranslations} from 'next-intl/server';
import Link from 'next/link';
import { getCurrentSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function RegisterSuccessPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('auth');
  const current = await getCurrentSession();
  const params = (await searchParams) ?? {};
  const verificationRequired = Boolean(params.verification);
  const email = Array.isArray(params.email) ? params.email[0] : params.email;

  return <div className="admin-auth-page register-page register-success-page">
    <section className="login-hero-panel register-hero-panel" aria-label="Tabularium">
      <div>
        <p className="login-kicker">Tabularium</p>
        <h1>{tr('workspaceReady')}</h1>
        <p>{tr('yourWorkspaceHasBeenCreated')}</p>
      </div>
    </section>
    <section className="login-form-panel register-form-panel">
      <section className="card form admin-auth-card">
        <div className="login-form-heading">
          <p className="login-kicker">{tr('complete')}</p>
          <h2>{verificationRequired ? tr('checkYourEmail') : tr('registrationComplete')}</h2>
          <p className="muted">
            {verificationRequired
              ? tr('weSentAVerificationLinkToIt', {v0: email || tr('yourEmailAddress')})
              : tr('yourAccountAndPersonalWorkspaceHaveBeen')}
          </p>
        </div>
        <div className="actions-row right-actions login-actions register-success-actions">
          {current ? <Link className="btn btn-lg btn-primary" href="/">{tr('openTheApp')}</Link> : verificationRequired
            ? <Link className="btn btn-lg btn-primary" href={`/resend-verification?email=${encodeURIComponent(email || '')}`}>{tr('resend')}</Link>
            : <Link className="btn btn-lg btn-primary" href="/login">{tr('signIn2')}</Link>}
        </div>
      </section>
    </section>
  </div>;
}
