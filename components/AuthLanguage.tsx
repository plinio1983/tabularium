'use client';

import {useTransition} from 'react';
import {useLocale} from 'next-intl';
import {languages, type Language} from '@/i18n/config';
import {changeLanguage} from '@/app/auth/language';

export default function AuthLanguage({options, label, admin = false}: {
  options: Language[]; label: string; admin?: boolean;
}) {
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  if (options.length < 2) return null;
  return <label>
    <span>{label}</span>
    <select value={options.find(code => languages[code].locale === locale)} disabled={pending}
      onChange={event => {
        const language = event.currentTarget.value;
        startTransition(() => changeLanguage(language, admin));
      }}>
      {options.map(code => <option key={code} value={code} lang={code}>{languages[code].flag} {languages[code].name}</option>)}
    </select>
  </label>;
}
