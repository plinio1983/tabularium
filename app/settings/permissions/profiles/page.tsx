import {getTranslations} from 'next-intl/server';
import {requireWorkspaceRole,workspaceManagementRoles} from '@/lib/auth';
import {effectiveGrants} from '@/lib/access-profile';
import {prisma} from '@/lib/prisma';
import PermissionSection, {type FeedbackParams} from '../PermissionSection';
import {ProfileManager} from '../PermissionManager';

export default async function ProfilesPage({searchParams}:{searchParams:Promise<FeedbackParams>}) {
  const tr = await getTranslations('settings');
  const {workspace} = await requireWorkspaceRole(workspaceManagementRoles,'/settings/permissions/profiles');
  const profiles = await prisma.workspaceAccessProfile.findMany({
    where:{workspaceId:workspace.id},orderBy:{name:'asc'},include:{_count:{select:{members:true}}}
  });
  return <PermissionSection title={tr('profiles')} help={tr('profilesHelp')} params={await searchParams}>
    <ProfileManager profiles={profiles.map(({id,name,permissions,_count})=>({
      id,name,permissions:effectiveGrants(permissions),count:_count.members
    }))}/>
  </PermissionSection>;
}
