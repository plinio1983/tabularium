import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import PersonalWorkspace from './PersonalWorkspace';
import { updateWorkspaceNameAction, workspaceAction } from './actions';
import InfoHint from '@/components/InfoHint';
import DetailBackButton from '@/components/DetailBackButton';

export const dynamic = 'force-dynamic';

const roleLabels: Record<string, string> = {
  OWNER: 'Proprietario',
  ADMIN: 'Admin',
  ACCOUNTANT: 'Contabile',
  VIEWER: 'Lettore'
};

const errorMessages: Record<string, string> = {
  unavailable:'Accesso non disponibile. Controlla che l’invito sia valido e le società siano attive.',
  forbidden: 'Non hai i permessi per modificare questo workspace.',
  invalid: 'Inserisci un nome workspace valido.'
};

export default async function WorkspaceAccountPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const current = await requireSession('/account/workspace');
  const params = (await searchParams) ?? {};
  const {membership,user,memberships}=current;
  const restricted=membership?.accessProfileId!=null;
  const canEditWorkspace=!restricted && (membership?.role==='OWNER' || membership?.role==='ADMIN');
  const [invites,owned]=await Promise.all([
    prisma.workspaceInvitation.findMany({
      where:{email:user.email.toLowerCase(),expiresAt:{gt:new Date()},workspace:{members:{none:{userId:user.id}}}},
      select:{id:true,expiresAt:true,workspace:{select:{name:true}},accessProfile:{select:{name:true}}},
      orderBy:{expiresAt:'asc'}
    }),
    prisma.workspace.findFirst({where:{ownerId:user.id},select:{id:true}})
  ]);
  const others=memberships.filter(m=>m.id!==membership?.id);
  const role=membership?.accessProfile?.name ?? (membership && roleLabels[membership.role]);

  return <div className="grid admin-page settings-admin-page workspace-settings-page workspace-access">
    <div className="toolbar-card">
      <div>
        <h2>Workspace</h2>
        <p className="muted info-hint-desktop-text">Gestisci i tuoi workspace e gli inviti ricevuti.</p>
      </div>
      {membership && <DetailBackButton href={restricted?'/area':'/settings'}/>}
    </div>
    <ActionFeedbackBanner searchParams={params} errorMessages={errorMessages} savedMessages={{declined:'Invito rifiutato.'}}
      defaultSavedMessage="Workspace aggiornato." defaultErrorMessage="Impossibile aggiornare il workspace."/>
    {membership && <section className="card workspace-profile-card">
      <div className="workspace-profile-icon" aria-hidden="true">▦</div>
      <div className="workspace-profile-copy">
        <span className="workspace-profile-eyebrow">Workspace attivo</span>
        <h3>{membership.workspace.name}</h3>
        <span className="ml-0 badge workspace-role-badge workspace-role-badge-mobile">{role}</span>
        <p className="muted">{user.email}</p>
        {current.company && <Link className="workspace-open-link" href={restricted?'/area':'/'}>Apri workspace →</Link>}
      </div>
      <span className="badge workspace-role-badge workspace-role-badge-desktop">{role}</span>
    </section>}

    {invites.length>0 && <section className="card settings-entity-list-card">
      <div className="settings-entity-list-heading"><h3>Inviti ricevuti</h3></div>
      <div className="settings-entity-list">{invites.map(invite=>
        <article className="settings-entity-item" key={invite.id}>
          <span className="settings-entity-icon" aria-hidden="true">✉</span>
          <div className="settings-entity-copy">
            <strong>{invite.workspace.name}</strong>
            <span><b>{invite.accessProfile.name}</b> · Scade il {invite.expiresAt.toLocaleDateString('it-IT')}</span>
          </div>
          <div className="settings-entity-actions">
            <form action={workspaceAction}>
              <input type="hidden" name="id" value={invite.id}/>
              <input type="hidden" name="action" value="decline"/>
              <button type="submit" className="btn btn-lg btn-default">Rifiuta</button>
            </form>
            <form action={workspaceAction}>
              <input type="hidden" name="id" value={invite.id}/>
              <input type="hidden" name="action" value="accept"/>
              <button type="submit" className="btn btn-lg btn-primary">✓ Accetta</button>
            </form>
          </div>
        </article>)}</div>
    </section>}

    {(others.length>0 || !owned) && <section className="card settings-entity-list-card">
      <div className="settings-entity-list-heading"><h3>I miei workspace</h3></div>
      <div className="settings-entity-list">
        {others.map(m=><article className="settings-entity-item" key={m.id}>
          <span className="settings-entity-icon" aria-hidden="true">▦</span>
          <div className="settings-entity-copy"><strong>{m.workspace.name}</strong>
            <span>{m.accessProfile?.name ?? roleLabels[m.role]}</span></div>
          <form action={workspaceAction} className="settings-entity-actions">
            <input type="hidden" name="id" value={m.workspaceId}/>
            {m.accessProfileId && !m.allowedCompanyIds.length ? <span className="badge">Sospeso</span> :
              <><input type="hidden" name="action" value="switch"/><button type="submit" className="btn btn-lg btn-primary">⇄ Cambia</button></>}
          </form>
        </article>)}
        {!owned && <article className="settings-entity-item">
          <span className="settings-entity-icon" aria-hidden="true">👤</span>
          <div className="settings-entity-copy"><strong>Workspace personale</strong>
            <span>Crea un’area indipendente con le tue società.</span></div>
          <div className="settings-entity-actions"><PersonalWorkspace/></div>
        </article>}
      </div>
    </section>}

    {canEditWorkspace && current.workspace && <>
    <section className="card workspace-account-card workspace-edit-card">
      <div className="workspace-card-heading">
        <span className="workspace-card-heading-icon" aria-hidden="true">✎</span>
        <div>
          <div className="info-title-row">
            <h3>Informazioni workspace</h3>
            <InfoHint title="Informazioni workspace" compactOnly>Il nome è visibile a tutti gli utenti di questo workspace.</InfoHint>
          </div>
        </div>
      </div>
      <form action={updateWorkspaceNameAction} className="form workspace-edit-form">
        <div className="app-form-field">
          <label className="app-form-field-label" htmlFor="workspace-name">
            <span className="app-form-field-icon" aria-hidden="true">▦</span>
            <span>Nome workspace</span>
          </label>
          <input id="workspace-name" name="name" defaultValue={current.workspace.name} required maxLength={100}/>
          <small className="app-form-field-hint info-hint-desktop-text">Questo nome sarà visibile agli utenti che lavorano nel workspace.</small>
        </div>
        <div className="actions-row workspace-form-actions">
          <Link data-page-transition="backward" className="btn btn-lg btn-default" href="/settings"><span className="btn-icon">×</span> Annulla</Link>
          <button type="submit" className="btn btn-lg btn-primary"><span className="btn-icon">✓</span> Salva workspace</button>
        </div>
      </form>
    </section>

    <Link className="card workspace-audit-link" href="/account/workspace/audit">
      <span className="workspace-card-heading-icon" aria-hidden="true">☷</span>
      <span>
        <strong>Registro attività</strong>
        <small>Consulta le ultime operazioni sensibili eseguite nel workspace.</small>
      </span>
      <span className="settings-main-link-arrow" aria-hidden="true">›</span>
    </Link>
    </>}
  </div>;
}
