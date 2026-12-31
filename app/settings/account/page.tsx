import {getTranslations} from 'next-intl/server';
import {getLayoutSession} from '@/i18n/session';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import InfoHint from '@/components/InfoHint';
import { redirect } from 'next/navigation';
import {availableLanguages, languages, resolveLanguage} from '@/i18n/config';
import { revokeOtherSessionsAction, updateAccountAction } from './actions';
import AccountCancelButton from './AccountCancelButton';
import { prisma } from '@/lib/prisma';
import DetailBackButton from '@/components/DetailBackButton';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AccountSettingsPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const current = await getLayoutSession();
  if (!current) redirect('/login?next=/settings/account');
  const [t, common] = await Promise.all([getTranslations('account'), getTranslations('common')]);
  const errorMessages = {
    invalid: t('invalidEmail'), email_exists: t('emailExists'), language: t('invalidLanguage')
  };
  const options = availableLanguages();
  const params = (await searchParams) ?? {};
  const sessionsRevoked = Array.isArray(params.sessionsRevoked) ? params.sessionsRevoked[0] : params.sessionsRevoked;
  const activeSessions = await prisma.authSession.count({
    where: { userId: current.user.id, expiresAt: { gt: new Date() } }
  });

  return <div className="grid admin-page settings-admin-page account-settings-page">
    <div className="toolbar-card">
      <div>
        <div className="info-title-row"><h2>{t('title')}</h2><InfoHint compactOnly title={t('title')}>{t('intro')}</InfoHint></div><p className="muted info-hint-desktop-text">{t('intro')}</p>
      </div>
      <DetailBackButton label={common('back')} href="/settings" />
    </div>

    <form action={updateAccountAction} className="card form app-record-form account-settings-form account-styled-form">
      <div className="account-form-intro full">
        <span className="account-form-intro-icon" aria-hidden="true">◎</span>
        <div>
          <div className="info-title-row"><h3>{t('profile')}</h3><InfoHint compactOnly title={t('personal')}>{t('profileHint')}</InfoHint></div><p className="muted info-hint-desktop-text">{t('profileHint')}</p>
        </div>
      </div>
      <ActionFeedbackBanner closeLabel={common('closeNotification')} searchParams={params} errorMessages={errorMessages}
        defaultSavedMessage={t('saved')} defaultErrorMessage={t('failed')}/>

      <details className="form-section full account-form-section" open>
        <summary>
          <span>{t('details')}</span>
          <small>{t('detailsHint')}</small>
        </summary>
        <div className="form-section-grid account-form-section-grid">
          <div className="app-form-field">
            <label className="app-form-field-label" htmlFor="account-name">
              <span className="app-form-field-icon" aria-hidden="true">◎</span>
              <span>{t('name')}</span>
            </label>
            <input id="account-name" name="name" defaultValue={current.user.name ?? ''} autoComplete="name" />
          </div>
          <div className="app-form-field">
            <label className="app-form-field-label" htmlFor="account-email">
              <span className="app-form-field-icon" aria-hidden="true">@</span>
              <span>{t('email')}</span>
            </label>
            <input id="account-email" name="email" type="email" defaultValue={current.user.email} autoComplete="email" required />
          </div>
          {options.length > 1 && <div className="app-form-field full">
            <label className="app-form-field-label" htmlFor="account-language">
              <span className="app-form-field-icon" aria-hidden="true">◎</span>
              <span>{t('language')}</span>
            </label>
            <span className="app-select-control">
              <select id="account-language" name="language" defaultValue={resolveLanguage(current.user.language)} required>
                {options.map(code => <option key={code} value={code} lang={code}>{languages[code].flag} {languages[code].name}</option>)}
              </select>
              <span className="app-select-caret" aria-hidden="true">⌄</span>
            </span>
          </div>}
        </div>
      </details>

      <div className="actions-row full form-actions-row account-form-actions">
        <AccountCancelButton />
        <button type="submit" className="btn btn-lg btn-primary"><span className="btn-icon">✓</span> {t('save')}</button>
      </div>
    </form>
    <section className="card account-sessions-card account-password-link-card">
      <div className="account-sessions-heading">
        <span className="account-form-intro-icon" aria-hidden="true">●</span>
        <div>
          <h3>{t('password')}</h3>
          <p className="muted">{current.user.passwordHash
            ? t('passwordHint')
            : t('googleHint')}</p>
        </div>
        <Link className="btn btn-lg btn-primary" href="/settings/account/password">
          <span className="btn-icon" aria-hidden="true">✦</span> {t('change')}
        </Link>
      </div>
    </section>
    <section className="card account-sessions-card">
      <div className="account-sessions-heading">
        <span className="account-form-intro-icon" aria-hidden="true">⌁</span>
        <div>
          <div className="info-title-row"><h3>{t('sessions')}</h3><InfoHint compactOnly title={t('sessionsTitle')}>{t('sessionsHint')}</InfoHint></div><p className="muted info-hint-desktop-text">{t('sessionsHint')}</p>
        </div>
        <span className="badge">{t('count', {count: activeSessions})}</span>
      </div>
      {sessionsRevoked && /^\d+$/.test(sessionsRevoked) ? <div className="form-summary"><strong>{t('revoked', {count: Number(sessionsRevoked)})}</strong></div> : null}
      <form action={revokeOtherSessionsAction}>
        <button type="submit" className="btn btn-lg btn-default" disabled={activeSessions <= 1}>
          <span className="btn-icon" aria-hidden="true">↪</span> {t('disconnect')}
        </button>
      </form>
    </section>
  </div>;
}
