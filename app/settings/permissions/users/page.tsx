import {getTranslations, getLocale} from 'next-intl/server';
import {revokeInvitation} from '../actions';
import {requireWorkspaceRole,workspaceManagementRoles} from '@/lib/auth';
import {effectiveGrants} from '@/lib/access-profile';
import {prisma} from '@/lib/prisma';
import PermissionSection, {type FeedbackParams} from '../PermissionSection';
import {UserManager} from '../PermissionManager';

export default async function UsersPage({searchParams}:{searchParams:Promise<FeedbackParams>}) {
  const tr = await getTranslations('settings');
  const locale = await getLocale();
  const {workspace,companies,user} = await requireWorkspaceRole(workspaceManagementRoles,'/settings/permissions/users');
  const params = await searchParams;
  const [profiles,invitations,members] = await Promise.all([
    prisma.workspaceAccessProfile.findMany({where:{workspaceId:workspace.id},orderBy:{name:'asc'},select:{id:true,name:true,permissions:true}}),
    prisma.workspaceInvitation.findMany({where:{workspaceId:workspace.id,expiresAt:{gt:new Date()}},
      orderBy:{expiresAt:'asc'},include:{accessProfile:{select:{name:true}}}}),
    prisma.workspaceMember.findMany({where:{workspaceId:workspace.id},orderBy:{id:'asc'},
      include:{user:{select:{email:true,name:true,isSystemAdmin:true,isActive:true,emailVerifiedAt:true,googleEmailVerified:true}}}})
  ]);
  return <PermissionSection title={tr('users')} help={tr('usersHelp')} params={params}>
    <UserManager key={String(params.saved==='invite')} invite={params.saved==='invite'}
      profiles={profiles.map(({id,name,permissions})=>({id,name,permissions:effectiveGrants(permissions)}))}
      companies={companies.map(({id,name})=>({id,name}))}
      members={members.map(m=>({
        id:m.id, name:m.user.name || m.user.email, email:m.user.email, role:m.role,
        profileId:m.accessProfileId, companyIds:m.allowedCompanyIds,
        self:m.userId===user.id, active:m.user.isActive, pending:!m.user.emailVerifiedAt && !m.user.googleEmailVerified,
        protected:m.user.isSystemAdmin || m.userId===workspace.ownerId || m.userId===user.id || ['ADMIN','OWNER'].includes(m.role)
      }))}/>
    {invitations.length>0 && <section className="card settings-entity-list-card">
      <div className="settings-entity-list-heading"><h3>{tr('pendingInvitations')}</h3></div>
      <div className="settings-entity-list">{invitations.map(invite=>
        <article className="settings-entity-item" key={invite.id}>
          <span className="settings-entity-icon" aria-hidden="true">✉</span>
          <div className="settings-entity-copy">
            <strong>{invite.email}</strong>
            <span><b>{invite.accessProfile.name}</b> · {companies.filter(c=>invite.allowedCompanyIds.includes(c.id)).map(c=>c.name).join(', ')}</span>
            <span>{tr('expiresOn')} {invite.expiresAt.toLocaleDateString(locale)}</span>
          </div>
          <form action={revokeInvitation} className="settings-entity-actions">
            <input type="hidden" name="invitation" value={invite.id}/>
            <button type="submit" className="btn btn-lg btn-danger">{tr('revoke')}</button>
          </form>
        </article>)}</div>
    </section>}
  </PermissionSection>;
}
