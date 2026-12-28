import type {ReactNode} from 'react';
import DetailBackButton from '@/components/DetailBackButton';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';

const messages: Record<string,string> = {
  invite:'Profilo creato.', profile:'Profilo salvato.',
  invited:'Invito disponibile per 7 giorni. Email in coda per l’invio.',
  inApp:'Invito salvato in Workspace. Email non inviata. Avvisa il destinatario.',
  pending:'Invito già in attesa. Revocalo prima di inviarne uno diverso.',
  revoked:'Invito revocato.',
  assigned:'Accesso aggiornato.', suspended:'Accesso sospeso per questo workspace.',
  invalid:'Controlla i dati inseriti.', companies:'Seleziona almeno una società attiva.',
  duplicate:'Esiste già un profilo con questo nome.', exists:'Questo utente fa già parte del workspace.',
  retry:'I dati sono cambiati. Riprova.'
};

export type FeedbackParams = {saved?:string;error?:string};

export default function PermissionSection({title,help,back="/settings/permissions",params,children}:{
  title:string; help:string; back?:string; params?:FeedbackParams; children:ReactNode;
}) {
  return <div className="grid admin-page settings-admin-page categories-settings-page permissions-page">
    <div className="toolbar-card">
      <div>
        <h2>{title}</h2>
        <p className="muted info-hint-desktop-text">{help}</p>
      </div>
      <DetailBackButton href={back}/>
    </div>
    {params && <ActionFeedbackBanner searchParams={params} savedMessages={messages} errorMessages={messages}/>}
    {children}
  </div>;
}
