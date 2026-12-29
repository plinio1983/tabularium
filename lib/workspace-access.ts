import type {Prisma} from '@/generated/prisma/client';
import {writeAuditLog} from './audit';
import {ensureWorkspaceDefaults} from './workspace-defaults';

type Actor = {userId:number; sessionId:number};
type Db = Prisma.TransactionClient;

export async function activateWorkspace(tx:Db, actor:Actor, workspaceId:number) {
  const {userId,sessionId}=actor;
  const member=await tx.workspaceMember.findUnique({
    where:{workspaceId_userId:{workspaceId,userId}},
    select:{accessProfileId:true,allowedCompanyIds:true}
  });
  if (!member) return null;
  const restricted=member.accessProfileId!==null;
  const company=await tx.company.findFirst({
    where:{workspaceId,isActive:true,...(restricted ? {id:{in:member.allowedCompanyIds}} : {})},
    orderBy:[{isDefault:'desc'},{name:'asc'},{id:'asc'}],select:{id:true}
  });
  if (!company) return null;
  await tx.authSession.update({
    where:{id:sessionId,userId,expiresAt:{gt:new Date()}},
    data:{workspaceId,activeCompanyId:company.id}
  });
  await writeAuditLog({workspaceId,userId,action:'SWITCH',entityType:'Workspace',entityId:workspaceId},tx);
  return restricted ? '/area' : '/';
}

export async function respondToInvitation(tx:Db, actor:Actor, id:number, accept:boolean) {
  const {userId}=actor;
  const recipient=await tx.user.findUnique({
    where:{id:userId,isActive:true,isSystemAdmin:false},select:{email:true,emailVerifiedAt:true,googleEmailVerified:true}
  });
  if (!recipient || !(recipient.emailVerifiedAt || recipient.googleEmailVerified)) return null;
  const where={id,email:recipient.email.toLowerCase(),expiresAt:{gt:new Date()}};
  const invite=await tx.workspaceInvitation.findFirst({where});
  if (!invite) return null;
  const {workspaceId,accessProfileId,allowedCompanyIds}=invite;
  if (accept) {
    if (!allowedCompanyIds.length || await tx.company.count({
      where:{workspaceId,isActive:true,id:{in:allowedCompanyIds}}
    })!==allowedCompanyIds.length) return null;
    if (await tx.workspaceMember.findUnique({where:{workspaceId_userId:{workspaceId,userId}}})) return null;
  }
  // Consume the exact invitation once, in the same transaction as the assignment.
  const result=await tx.workspaceInvitation.deleteMany({where});
  if (!result.count) return null;
  if (accept) {
    await tx.workspaceMember.create({data:{workspaceId,userId,role:'VIEWER',accessProfileId,allowedCompanyIds}});
  }
  await writeAuditLog({workspaceId,userId,action:accept?'ACCEPT':'DECLINE',entityType:'WorkspaceInvitation',
    entityId:id,metadata:{accessProfileId,allowedCompanyIds}},tx);
  return accept ? activateWorkspace(tx,actor,workspaceId) : '/account/workspace?saved=declined';
}

export async function createPersonalWorkspace(tx:Db,actor:Actor,name:string) {
  const {userId}=actor;
  if (await tx.workspace.findFirst({where:{ownerId:userId},select:{id:true}})) return null;
  const workspace=await tx.workspace.create({data:{
    name,ownerId:userId,members:{create:{userId,role:'OWNER'}}
  }});
  await ensureWorkspaceDefaults(workspace.id,tx);
  await writeAuditLog({workspaceId:workspace.id,userId,action:'CREATE',entityType:'Workspace',entityId:workspace.id},tx);
  return activateWorkspace(tx,actor,workspace.id);
}

// Preserve explicit deep links. For a normal sign-in, surface invitations and multiple memberships.
export async function workspaceLanding(db:Db,user:{id:number;email:string},next:string) {
  if (!['/','/register/success','/?emailVerified=1'].includes(next)) return next;
  const [memberships,invite]=await Promise.all([
    db.workspaceMember.count({where:{userId:user.id}}),
    db.workspaceInvitation.findFirst({
      where:{email:user.email.toLowerCase(),expiresAt:{gt:new Date()},workspace:{members:{none:{userId:user.id}}}},
      select:{id:true}
    })
  ]);
  return memberships!==1 || invite ? '/account/workspace' : next;
}
