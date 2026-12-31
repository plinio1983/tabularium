import {getTranslations} from 'next-intl/server';
import {requireSession} from '@/lib/auth';
import {redirect} from 'next/navigation';

export default async function Unavailable() {
  const tr = await getTranslations('settings');
  const current = await requireSession();
  if (!current.membership?.accessProfileId || current.company) redirect('/');
  return <section className="card"><h2>{tr('accessPaused')}</h2>
    <p>{tr('noCompaniesAvailable')}</p></section>;
}
