import {getTranslations} from 'next-intl/server';
import {getLayoutSession} from '@/i18n/session';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import InfoHint from '@/components/InfoHint';
import {redirect} from 'next/navigation';
import Link from 'next/link';

import DetailBackButton from '@/components/DetailBackButton';
import {updatePasswordAction} from '../actions';

export const dynamic = 'force-dynamic';

export default async function PasswordSettingsPage({searchParams}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const current = await getLayoutSession();
  if (!current) redirect('/login?next=/settings/account/password');
  const [t, common] = await Promise.all([getTranslations('account'), getTranslations('common')]);
  const errorMessages = {
    invalid: t('passwordRequired'), password: t('passwordIncorrect'),
    password_short: t('passwordLength'), password_mismatch: t('passwordMismatch')
  };
  const params = (await searchParams) ?? {};

  return <div className="grid admin-page settings-admin-page account-settings-page">
    <div className="toolbar-card">
      <div>
        <div className="info-title-row"><h2>{t('change')}</h2><InfoHint compactOnly title={t('password')}>{t('passwordIntro')}</InfoHint></div><p className="muted info-hint-desktop-text">{t('passwordIntro')}</p>
      </div>
      <DetailBackButton label={common('back')} href="/settings/account"/>
    </div>

    <form action={updatePasswordAction} className="card form app-record-form account-settings-form account-styled-form account-password-form">
      <div className="account-form-intro full">
        <span className="account-form-intro-icon" aria-hidden="true">●</span>
        <div>
          <h3>{current.user.passwordHash ? t('editPassword') : t('setPassword')}</h3>
          <p className="muted">{t('passwordLength')}</p>
        </div>
      </div>
      <ActionFeedbackBanner closeLabel={common('closeNotification')} searchParams={params} errorMessages={errorMessages}
        defaultSavedMessage={t('passwordSaved')} defaultErrorMessage={t('passwordFailed')}/>

      <details className="form-section full account-form-section" open>
        <summary>
          <span>{t('credentials')}</span>
          <small>{t('confirmHint')}</small>
        </summary>
        <div className="form-section-grid account-form-section-grid account-password-grid">
          {current.user.passwordHash ? <div className="app-form-field">
            <label className="app-form-field-label" htmlFor="account-current-password">
              <span className="app-form-field-icon" aria-hidden="true">●</span>
              <span>{t('currentPassword')}</span>
            </label>
            <input id="account-current-password" name="currentPassword" type="password" autoComplete="current-password" required autoFocus/>
          </div> : null}
          <div className="app-form-field">
            <label className="app-form-field-label" htmlFor="account-new-password">
              <span className="app-form-field-icon" aria-hidden="true">✦</span>
              <span>{t('newPassword')}</span>
            </label>
            <input id="account-new-password" name="newPassword" type="password" autoComplete="new-password" minLength={10} required autoFocus={!current.user.passwordHash}/>
            <small className="app-form-field-hint">{t('minimum')}</small>
          </div>
          <div className="app-form-field">
            <label className="app-form-field-label" htmlFor="account-confirm-password">
              <span className="app-form-field-icon" aria-hidden="true">✓</span>
              <span>{t('confirmPassword')}</span>
            </label>
            <input id="account-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={10} required/>
          </div>
        </div>
      </details>

      <div className="actions-row full form-actions-row account-form-actions">
        <Link data-page-transition="backward" className="btn btn-lg btn-default" href="/settings/account"><span className="btn-icon">×</span> {common('cancel')}</Link>
        <button type="submit" className="btn btn-lg btn-primary"><span className="btn-icon">✓</span> {t('savePassword')}</button>
      </div>
    </form>
  </div>;
}
