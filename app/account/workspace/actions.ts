'use server';

import { redirect } from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {activateWorkspace,createPersonalWorkspace,respondToInvitation} from '@/lib/workspace-access';
import { requireSession, requireWorkspace, type WorkspaceRoleName } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? '').trim();
}

export async function updateWorkspaceNameAction(formData: FormData) {
  const current = await requireWorkspace('/account/workspace');
  const role = current.membership.role as WorkspaceRoleName;
  if (role !== 'OWNER' && role !== 'ADMIN') redirect('/account/workspace?error=forbidden');

  const name = value(formData, 'name');
  if (!name) redirect('/account/workspace?error=invalid');

  await prisma.workspace.update({
    where: { id: current.workspace.id },
    data: { name }
  });

  redirect('/account/workspace?saved=1');
}

export async function workspaceAction(data:FormData) {
  const current=await requireSession('/account/workspace');
  const actor={userId:current.user.id,sessionId:current.session.id};
  const action=value(data,'action');
  const id=Number(data.get('id'));
  const name=value(data,'name');
  if (action==='create' && (!name || name.length>100)) redirect('/account/workspace?error=invalid');
  if (action!=='create' && (!Number.isSafeInteger(id)||id<1)) redirect('/account/workspace?error=unavailable');
  const destination=await prisma.$transaction(async tx=>{
    if (action==='create') return createPersonalWorkspace(tx,actor,name);
    if (action==='switch') return activateWorkspace(tx,actor,id);
    if (action==='accept'||action==='decline') return respondToInvitation(tx,actor,id,action==='accept');
    return null;
  },{isolationLevel:'Serializable',timeout:20000}).catch(error=>{
    if (['P2002','P2025','P2034','P2003'].includes(error.code)) return null;
    throw error;
  });
  revalidatePath('/','layout');
  redirect(destination || '/account/workspace?error=unavailable');
}
