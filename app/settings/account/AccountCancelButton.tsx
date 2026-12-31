'use client';

import {useTranslations} from 'next-intl';
import {useRouter} from 'next/navigation';

export default function AccountCancelButton() {
  const t = useTranslations('common');
  const router = useRouter();
  return <button
    type="button"
    className="btn btn-lg btn-default"
    onClick={() => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        router.replace('/');
      }
    }}
  >
    <span className="btn-icon">×</span> {t('cancel')}
  </button>;
}
