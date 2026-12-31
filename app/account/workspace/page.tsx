import {getTranslations, getLocale} from 'next-intl/server';
import ActionFeedbackBanner from '@/components/ActionFeedbackBanner';
import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import {prisma} from '@/lib/prisma';
import PersonalWorkspace from './PersonalWorkspace';
import { updateWorkspaceNameAction, workspaceAction } from './actions';
import InfoHint from '@/components/InfoHint';
import DetailBackButton from '@/components/DetailBackButton';

export const dynamic = 'force-dynamic';

export default async function WorkspaceAccountPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const tr = await getTranslations('settings');
  const locale = await getLocale();
  const roleLabels: Record<string, string> = {
    OWNER: tr('owner'),
    ADMIN: tr('admin'),
    ACCOUNTANT: tr('accountant'),
    VIEWER: tr('viewer')
  };
  const errorMessages: Record<string, string> = {
    unavailable:tr('accessUnavailableCheckThatTheInvitationIs'),
    forbidden: tr('youDoNotHavePermissionToEdit'),
    invalid: tr('enterAValidWorkspaceName')
  };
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
        <h2>{tr('workspace')}</h2>
        <p className="muted info-hint-desktop-text">{tr('manageYourWorkspacesAndInvitations')}</p>
      </div>
      {membership && <DetailBackButton href={restricted?'/area':'/settings'}/>}
    </div>
    <ActionFeedbackBanner searchParams={params} errorMessages={errorMessages} savedMessages={{declined:tr('invitationDeclined')}}
      defaultSavedMessage={tr('workspaceUpdated')} defaultErrorMessage={tr('couldNotUpdateWorkspace')}/>
    {membership && <section className="card workspace-profile-card">
      <div className="workspace-profile-icon" aria-hidden="true">▦</div>
      <div className="workspace-profile-copy">
        <span className="workspace-profile-eyebrow">{tr('activeWorkspace')}</span>
        <h3>{membership.workspace.name}</h3>
        <span className="ml-0 badge workspace-role-badge workspace-role-badge-mobile">{role}</span>
        <p className="muted">{user.email}</p>
        {current.company && <Link className="workspace-open-link" href={restricted?'/area':'/'}>{tr('openWorkspace')}</Link>}
      </div>
      <span className="badge workspace-role-badge workspace-role-badge-desktop">{role}</span>
    </section>}

    {invites.length>0 && <section className="card settings-entity-list-card">
      <div className="settings-entity-list-heading"><h3>{tr('invitationsReceived')}</h3></div>
      <div className="settings-entity-list">{invites.map(invite=>
        <article className="settings-entity-item" key={invite.id}>
          <span className="settings-entity-icon" aria-hidden="true">✉</span>
          <div className="settings-entity-copy">
            <strong>{invite.workspace.name}</strong>
            <span><b>{invite.accessProfile.name}</b> {tr('expiresOn2')} {invite.expiresAt.toLocaleDateString(locale)}</span>
          </div>
          <div className="settings-entity-actions">
            <form action={workspaceAction}>
              <input type="hidden" name="id" value={invite.id}/>
              <input type="hidden" name="action" value="decline"/>
              <button type="submit" className="btn btn-lg btn-default">{tr('decline')}</button>
            </form>
            <form action={workspaceAction}>
              <input type="hidden" name="id" value={invite.id}/>
              <input type="hidden" name="action" value="accept"/>
              <button type="submit" className="btn btn-lg btn-primary">{tr('accept')}</button>
            </form>
          </div>
        </article>)}</div>
    </section>}

    {(others.length>0 || !owned) && <section className="card settings-entity-list-card">
      <div className="settings-entity-list-heading"><h3>{tr('myWorkspaces')}</h3></div>
      <div className="settings-entity-list">
        {others.map(m=><article className="settings-entity-item" key={m.id}>
          <span className="settings-entity-icon" aria-hidden="true">▦</span>
          <div className="settings-entity-copy"><strong>{m.workspace.name}</strong>
            <span>{m.accessProfile?.name ?? roleLabels[m.role]}</span></div>
          <form action={workspaceAction} className="settings-entity-actions">
            <input type="hidden" name="id" value={m.workspaceId}/>
            {m.accessProfileId && !m.allowedCompanyIds.length ? <span className="badge">{tr('suspended')}</span> :
              <><input type="hidden" name="action" value="switch"/><button type="submit" className="btn btn-lg btn-primary">{tr('switch')}</button></>}
          </form>
        </article>)}
        {!owned && <article className="settings-entity-item">
          <span className="settings-entity-icon" aria-hidden="true">👤</span>
          <div className="settings-entity-copy"><strong>{tr('personalWorkspace')}</strong>
            <span>{tr('createASeparateWorkspaceForYourCompanies')}</span></div>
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
            <h3>{tr('workspaceInformation')}</h3>
            <InfoHint title={tr('workspaceInformation')} compactOnly>{tr('theNameIsVisibleToEveryoneIn')}</InfoHint>
          </div>
        </div>
      </div>
      <form action={updateWorkspaceNameAction} className="form workspace-edit-form">
        <div className="app-form-field">
          <label className="app-form-field-label" htmlFor="workspace-name">
            <span className="app-form-field-icon" aria-hidden="true">▦</span>
            <span>{tr('workspaceName')}</span>
          </label>
          <input id="workspace-name" name="name" defaultValue={current.workspace.name} required maxLength={100}/>
          <small className="app-form-field-hint info-hint-desktop-text">{tr('thisNameWillBeVisibleToUsers')}</small>
        </div>
        <div className="actions-row workspace-form-actions">
          <Link data-page-transition="backward" className="btn btn-lg btn-default" href="/settings"><span className="btn-icon">×</span> {tr('cancel')}</Link>
          <button type="submit" className="btn btn-lg btn-primary"><span className="btn-icon">✓</span> {tr('saveWorkspace')}</button>
        </div>
      </form>
    </section>

    <Link className="card workspace-audit-link" href="/account/workspace/audit">
      <span className="workspace-card-heading-icon" aria-hidden="true">☷</span>
      <span>
        <strong>{tr('activityLog')}</strong>
        <small>{tr('reviewRecentSensitiveActionsInThisWorkspace')}</small>
      </span>
      <span className="settings-main-link-arrow" aria-hidden="true">›</span>
    </Link>
    </>}
  </div>;
}
