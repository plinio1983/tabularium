import {requireWorkspaceRole,workspaceManagementRoles} from '@/lib/auth';
import {effectiveGrants} from '@/lib/access-profile';
import {prisma} from '@/lib/prisma';
import PermissionSection, {type FeedbackParams} from '../PermissionSection';
import {ProfileManager} from '../PermissionManager';

export default async function ProfilesPage({searchParams}:{searchParams:Promise<FeedbackParams>}) {
  const {workspace} = await requireWorkspaceRole(workspaceManagementRoles,'/settings/permissions/profiles');
  const profiles = await prisma.workspaceAccessProfile.findMany({
    where:{workspaceId:workspace.id},orderBy:{name:'asc'},include:{_count:{select:{members:true}}}
  });
  return <PermissionSection title="Profili" help="Le modifiche a un profilo si applicano a tutti gli utenti a cui è assegnato." params={await searchParams}>
    <ProfileManager profiles={profiles.map(({id,name,permissions,_count})=>({
      id,name,permissions:effectiveGrants(permissions),count:_count.members
    }))}/>
  </PermissionSection>;
}
