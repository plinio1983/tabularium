'use server';

import {authTranslator} from '@/i18n/auth';
import {preferredLanguage} from '@/i18n/preference';
import {resolveLanguage} from '@/i18n/config';
import {loginDestination, type SessionArea} from '@/lib/session-area';
import {workspaceLanding} from '@/lib/workspace-access';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { ensureWorkspaceDefaults } from '@/lib/workspace-defaults';
import {
  createSession,
  destroyCurrentSession,
  hashPassword,
  requireSystemAdmin,
  verifyPassword,
  type WorkspaceRoleName
} from '@/lib/auth';
import { checkAuthRateLimit, clearAuthFailures, recordAuthFailure } from '@/lib/auth-rate-limit';
import { issueEmailVerification } from '@/lib/account-email';

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? '').trim();
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function parseRole(role: string): WorkspaceRoleName {
  return ['OWNER', 'ADMIN', 'ACCOUNTANT', 'VIEWER'].includes(role) ? role as WorkspaceRoleName : 'VIEWER';
}

export async function setupFirstAdminAction(formData: FormData) {
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0) redirect('/admin/login');

  const email = normalizeEmail(value(formData, 'email'));
  const password = value(formData, 'password');
  const name = value(formData, 'name') || null;

  if (!email || !email.includes('@') || password.length < 10) {
    redirect('/admin/setup?error=invalid');
  }

  const user = await prisma.user.create({
    data: {
      email,
      name,
      isSystemAdmin: true,
      language: await preferredLanguage(),
      emailVerifiedAt: new Date(),
      passwordHash: hashPassword(password)
    }
  });

  await createSession(user.id, null, 'admin');
  redirect('/admin');
}

export async function loginAction(formData: FormData) {
  return authenticate(formData, 'app');
}

export async function adminLoginAction(formData: FormData) {
  return authenticate(formData, 'admin');
}

async function authenticate(formData: FormData, area: SessionArea) {
  const email = normalizeEmail(value(formData, 'email'));
  const password = value(formData, 'password');
  const next = loginDestination(value(formData, 'next'), area);
  const failurePath = area === 'admin' ? '/admin/login' : '/login';
  const throttle = await checkAuthRateLimit(email);
  if (!throttle.allowed) {
    redirect(`${failurePath}?error=rate_limited&next=${encodeURIComponent(next)}`);
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
    await recordAuthFailure(throttle.key);
    redirect(`${failurePath}?error=invalid&next=${encodeURIComponent(next)}`);
  }
  if (user.isSystemAdmin !== (area === 'admin')) {
    redirect(`${failurePath}?error=forbidden`);
  }
  if (!user.emailVerifiedAt && !user.googleEmailVerified) {
    redirect(`${failurePath}?error=email_unverified&email=${encodeURIComponent(email)}&next=${encodeURIComponent(next)}`);
  }

  await clearAuthFailures(throttle.key);
  if (area === 'admin') {
    await createSession(user.id, null, 'admin');
    redirect(next);
  }
  const membership = await prisma.workspaceMember.findFirst({
    where: { userId: user.id },
    orderBy: { id: 'asc' }
  });
  await createSession(user.id, membership?.workspaceId ?? null);
  redirect(await workspaceLanding(prisma,user,next));
}

export async function registerAction(formData: FormData) {
  const email = normalizeEmail(value(formData, 'email'));
  const password = value(formData, 'password');
  const name = value(formData, 'name') || null;
  const language = await preferredLanguage();
  const t = await authTranslator(language);
  const workspaceName = value(formData, 'workspaceName') || (name ? t('personalWorkspace', {name}) : t('myWorkspace'));
  const throttle = await checkAuthRateLimit(email);
  if (!throttle.allowed) redirect('/register?error=rate_limited');

  if (!email || !email.includes('@') || password.length < 10) {
    await recordAuthFailure(throttle.key);
    redirect('/register?error=invalid');
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    await recordAuthFailure(throttle.key);
    redirect('/register?error=exists');
  }

  const user = await prisma.user.create({
    data: {
      email,
      name,
      language,
      passwordHash: hashPassword(password)
    }
  });

  const workspace = await prisma.workspace.create({
    data: {
      name: workspaceName,
      ownerId: user.id,
      members: {
        create: {
          userId: user.id,
          role: 'OWNER'
        }
      }
    }
  });

  await ensureWorkspaceDefaults(workspace.id);
  await clearAuthFailures(throttle.key);
  await issueEmailVerification(user);
  redirect(`/register/success?verification=required&email=${encodeURIComponent(user.email)}`);
}

export async function adminLogoutAction() {
  await destroyCurrentSession('admin');
  redirect('/admin/login');
}

export async function systemToggleUserAction(formData: FormData) {
  const current = await requireSystemAdmin('/admin/users');
  const userId = Number(value(formData, 'userId'));
  const action = value(formData, 'action');
  if (!Number.isSafeInteger(userId) || userId <= 0 || current.user.id === userId)
    redirect('/admin/users?error=invalid');
  const change = {
    system_admin_on: {isSystemAdmin: true},
    system_admin_off: {isSystemAdmin: false},
    activate: {isActive: true},
    deactivate: {isActive: false}
  };
  if (!Object.hasOwn(change, action)) redirect('/admin/users?error=invalid');
  await prisma.$transaction(async tx => {
    const updated = await tx.user.updateMany({
      where: {id: userId, ...(action === 'system_admin_on'
        ? {ownedWorkspaces: {none: {}}, memberships: {none: {}}} : {})},
      data: change[action as keyof typeof change]
    });
    if (!updated.count) redirect('/admin/users?error=workspace');
    await tx.authSession.deleteMany({where: {userId}});
  }, {isolationLevel: 'Serializable'});
  redirect('/admin/users');
}

export async function systemCreateUserAction(formData: FormData) {
  await requireSystemAdmin('/admin/users');
  const email = normalizeEmail(value(formData, 'email'));
  const password = value(formData, 'password');
  const name = value(formData, 'name') || null;
  const language = resolveLanguage(value(formData, 'language'));
  const t = await authTranslator(language);
  const workspaceName = value(formData, 'workspaceName') || (name ? t('personalWorkspace', {name}) : t('userWorkspace'));
  const isSystemAdmin = value(formData, 'isSystemAdmin') === 'on';

  if (!email || !email.includes('@') || password.length < 10) {
    redirect('/admin/users?error=invalid');
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) redirect('/admin/users?error=exists');

  const user = await prisma.user.create({
    data: {
      email,
      name,
      isSystemAdmin,
      language,
      passwordHash: hashPassword(password)
    }
  });

  if (!isSystemAdmin) {
    const workspace = await prisma.workspace.create({
      data: {
        name: workspaceName,
        ownerId: user.id,
        members: {
          create: {
            userId: user.id,
            role: 'OWNER'
          }
        }
      }
    });

    await ensureWorkspaceDefaults(workspace.id);
  }
  await issueEmailVerification(user);
  redirect('/admin/users');
}

export async function systemAssignWorkspacePermissionAction(formData: FormData) {
  await requireSystemAdmin('/admin/workspaces');
  const userId = Number(value(formData, 'userId'));
  const workspaceId = Number(value(formData, 'workspaceId'));
  const role = parseRole(value(formData, 'role'));
  const action = value(formData, 'action');
  if (!Number.isInteger(userId) || !Number.isInteger(workspaceId)) redirect('/admin/workspaces?error=invalid');

  await prisma.$transaction(async tx => {
    const workspace = await tx.workspace.findUnique({where:{id:workspaceId},select:{ownerId:true}});
    if (!workspace || workspace.ownerId === userId) redirect('/admin/workspaces?error=invalid');
    if (action === 'remove') {
      await tx.workspaceMember.deleteMany({ where: { userId, workspaceId } });
      return;
    }
    const user = await tx.user.findUnique({where:{id:userId,isSystemAdmin:false,isActive:true}});
    if (!user || role === 'OWNER' || action !== 'assign') redirect('/admin/workspaces?error=invalid');
    await tx.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId, userId } },
      update: { role },
      create: { workspaceId, userId, role }
    });
  }, {isolationLevel:'Serializable'});
  redirect(`/admin/workspaces/${workspaceId}`);
}
