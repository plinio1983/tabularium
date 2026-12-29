'use server';

import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {requireWorkspaceRole, workspaceManagementRoles} from '@/lib/auth';
import {effectiveGrants,grantKeys, type Grant} from '@/lib/access-profile';
import {prisma} from '@/lib/prisma';
import {writeAuditLog} from '@/lib/audit';
import {notifyWorkspaceInvitation} from '@/lib/account-email';
import {z} from 'zod';

const profilesPath = '/settings/permissions/profiles';
const usersPath = '/settings/permissions/users';
function finish(status:string, path=usersPath):never {
  revalidatePath('/', 'layout');
  const key = ['profile','invited','inApp','assigned','suspended','revoked'].includes(status) ? 'saved' : 'error';
  redirect(path + '?' + key + '=' + status);
}
function idOf(data: FormData, key:string, path=usersPath) {
  const id = Number(data.get(key));
  if (!Number.isSafeInteger(id) || id < 1) finish('invalid',path);
  return id;
}

export async function saveProfile(data:FormData) {
  const path = data.get('invite')==='yes' ? usersPath : profilesPath;
  const {workspace, user} = await requireWorkspaceRole(workspaceManagementRoles, path);
  const workspaceId = workspace.id;
  const id = data.has('id') ? idOf(data, 'id',path) : null;
  const name = String(data.get('name') ?? '').trim();
  const requested = data.getAll('permission').map(String);
  if (!name || name.length > 60 || !requested.length || requested.some(key => !grantKeys.includes(key as Grant))) finish('invalid',path);
  const permissions = effectiveGrants(requested);
  try {
    await prisma.$transaction(async tx => {
      const profile = id
        ? await tx.workspaceAccessProfile.update({where:{id, workspaceId}, data:{name,permissions}})
        : await tx.workspaceAccessProfile.create({data:{workspaceId,name,permissions}});
      await writeAuditLog({workspaceId,userId:user.id,entityType:'WorkspaceAccessProfile',entityId:profile.id,
        action:id ? 'UPDATE' : 'CREATE', metadata:{name,permissions}},tx);
    });
  } catch (error) {
    if ((error as {code?:string}).code === 'P2002') finish('duplicate',path);
    if ((error as {code?:string}).code === 'P2025') finish('invalid',path);
    throw error;
  }
  if (!id && data.get('invite')==='yes') {
    revalidatePath('/settings/permissions', 'layout');
    redirect(path+'?saved=invite');
  }
  finish('profile',path);
}

export async function assignProfile(data:FormData) {
  const {workspace, user} = await requireWorkspaceRole(workspaceManagementRoles, usersPath);
  const workspaceId = workspace.id;
  const memberId = data.has('member') ? idOf(data,'member') : null;
  const suspend = memberId && data.get('action') === 'suspend';
  const email = String(data.get('email') ?? '').trim().toLowerCase();
  if (!memberId && !z.string().email().max(254).safeParse(email).success) finish('invalid');
  const ids = [...new Set(data.getAll('company').map(Number))];
  if (!suspend && (!ids.length || ids.some(id => !Number.isSafeInteger(id) || id < 1))) finish('companies');
  await prisma.$transaction(async tx => {
    const member = memberId ? await tx.workspaceMember.findFirst({
      where:{id:memberId,workspaceId,role:{in:['VIEWER','ACCOUNTANT']},user:{isSystemAdmin:false}}
    }) : null;
    if (memberId && (!member || member.userId === workspace.ownerId || member.userId === user.id)) finish('invalid');
    const accessProfileId = suspend ? member?.accessProfileId : idOf(data,'profile');
    if (!accessProfileId || !await tx.workspaceAccessProfile.findFirst({where:{id:accessProfileId,workspaceId}})) finish('invalid');
    if (!suspend && await tx.company.count({where:{workspaceId,isActive:true,id:{in:ids}}}) !== ids.length) finish('companies');
    if (member) {
      const assignment = {accessProfileId,allowedCompanyIds:suspend ? [] : ids,role:'VIEWER' as const};
      await tx.workspaceMember.update({where:{id:member.id,workspaceId},data:assignment});
      await writeAuditLog({workspaceId,userId:user.id,entityType:'WorkspaceMember',entityId:member.id,
        action:suspend ? 'SUSPEND' : 'UPDATE',metadata:assignment},tx);
      return;
    }
    if (await tx.user.findUnique({where:{email,isSystemAdmin:true},select:{id:true}})) finish('invalid');
    const existing = await tx.workspaceMember.findFirst({where:{workspaceId,user:{email}},select:{id:true}});
    if (existing) finish('exists');
    // Replace expired invitations only. A second request must not silently change a pending offer.
    await tx.workspaceInvitation.deleteMany({where:{workspaceId,email,expiresAt:{lte:new Date()}}});
    const invitation=await tx.workspaceInvitation.create({data:{
      workspaceId,email,accessProfileId,allowedCompanyIds:ids,expiresAt:new Date(Date.now()+7*86400000)
    }});
    await writeAuditLog({workspaceId,userId:user.id,entityType:'WorkspaceInvitation',entityId:invitation.id,
      action:'INVITE',metadata:{email,accessProfileId,allowedCompanyIds:ids}},tx);
  }, {isolationLevel:'Serializable'}).catch(error => {
    if (error.code === 'P2002') finish('pending');
    if (error.code === 'P2034') finish('retry');
    throw error;
  });
  if (!memberId) {
    const queued=await notifyWorkspaceInvitation(email,workspace.name).catch(()=>false);
    finish(queued ? 'invited' : 'inApp');
  }
  finish(suspend ? 'suspended' : 'assigned');
}

export async function revokeInvitation(data:FormData) {
  const {workspace,user}=await requireWorkspaceRole(workspaceManagementRoles,usersPath);
  const id=idOf(data,'invitation');
  await prisma.$transaction(async tx=>{
    const removed=await tx.workspaceInvitation.deleteMany({where:{id,workspaceId:workspace.id}});
    if (!removed.count) finish('retry');
    await writeAuditLog({workspaceId:workspace.id,userId:user.id,entityType:'WorkspaceInvitation',entityId:id,action:'REVOKE'},tx);
  });
  finish('revoked');
}
