import {requireSession} from '@/lib/auth';
import {redirect} from 'next/navigation';

export default async function Unavailable() {
  const current = await requireSession();
  if (!current.membership?.accessProfileId || current.company) redirect('/');
  return <section className="card"><h2>Accesso sospeso</h2>
    <p>Nessuna società attiva è disponibile per questo account. Contatta l’amministratore del workspace.</p></section>;
}
