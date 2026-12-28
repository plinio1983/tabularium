import 'dotenv/config';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {prisma} from '../lib/prisma';
import {activateWorkspace,createPersonalWorkspace,respondToInvitation,workspaceLanding} from '../lib/workspace-access';

test('workspace: personal creation, acceptance, isolation, expiry and suspension', {
  skip:process.env.WORKSPACE_TEST_DATABASE!=='1'
},async()=>{
  assert.ok(['localhost','127.0.0.1'].includes(process.env.POSTGRES_HOST ?? ''));
  const rollback=new Error('Rollback test data');
  await assert.rejects(prisma.$transaction(async tx=>{
    const account=async()=>tx.user.create({data:{email:randomUUID()+'@example.invalid',emailVerifiedAt:new Date()}});
    const user=await account(), owner=await account();
    const session=await tx.authSession.create({data:{userId:user.id,tokenHash:randomUUID(),expiresAt:new Date(Date.now()+3600000)}});
    const actor={userId:user.id,sessionId:session.id};
    assert.equal(await createPersonalWorkspace(tx,actor,'Personale'),'/');
    assert.equal(await createPersonalWorkspace(tx,actor,'Duplicato'),null);
    const personal=await tx.workspace.findFirstOrThrow({where:{ownerId:user.id}});
    const workspace=await tx.workspace.create({data:{name:'Condiviso',ownerId:owner.id}});
    const workspaceId=workspace.id;
    const profile=await tx.workspaceAccessProfile.create({data:{workspaceId,name:'Lettura',permissions:['tracking']}});
    const company=await tx.company.create({data:{workspaceId,name:'Autorizzata',code:'QA'}});
    const invite=await tx.workspaceInvitation.create({data:{workspaceId,accessProfileId:profile.id,
      email:owner.email,allowedCompanyIds:[company.id],expiresAt:new Date(Date.now()+60000)}});
    assert.equal(await activateWorkspace(tx,actor,workspaceId),null);
    assert.equal(await respondToInvitation(tx,actor,invite.id,true),null);
    await tx.workspaceInvitation.update({where:{id:invite.id},data:{email:user.email,expiresAt:new Date(0)}});
    assert.equal(await respondToInvitation(tx,actor,invite.id,true),null);
    await tx.workspaceInvitation.update({where:{id:invite.id},data:{expiresAt:new Date(Date.now()+60000)}});
    assert.equal(await workspaceLanding(tx,user,'/'),'/account/workspace');
    await tx.user.update({where:{id:user.id},data:{emailVerifiedAt:null}});
    assert.equal(await respondToInvitation(tx,actor,invite.id,true),null);
    await tx.user.update({where:{id:user.id},data:{emailVerifiedAt:new Date()}});
    await tx.company.update({where:{id:company.id},data:{isActive:false}});
    assert.equal(await respondToInvitation(tx,actor,invite.id,true),null);
    await tx.company.update({where:{id:company.id},data:{isActive:true}});
    assert.equal(await respondToInvitation(tx,actor,invite.id,true),'/area');
    assert.equal(await respondToInvitation(tx,actor,invite.id,true),null);
    const active=await tx.authSession.findUniqueOrThrow({where:{id:session.id}});
    assert.equal(active.workspaceId,workspaceId);
    assert.equal(active.activeCompanyId,company.id);
    assert.equal(await activateWorkspace(tx,actor,personal.id),'/');
    const own=await tx.authSession.findUniqueOrThrow({where:{id:session.id}});
    assert.notEqual(own.activeCompanyId,company.id);
    await tx.workspaceMember.updateMany({where:{userId:user.id,workspaceId},data:{allowedCompanyIds:[]}});
    assert.equal(await activateWorkspace(tx,actor,workspaceId),null);
    throw rollback;
  },{timeout:30000}),error=>error===rollback);
});
