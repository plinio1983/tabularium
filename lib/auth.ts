import {allowedPage, allows, type Grant, type ReceiptOperation} from './access-profile';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createHash, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';
import { prisma } from '@/lib/prisma';

import {sessionCookies, type SessionArea} from './session-area';
const sessionTtlDays = 14;
const sessionTtlSeconds = sessionTtlDays * 24 * 60 * 60;
const passwordIterations = 120000;
const passwordKeyLength = 64;
const passwordDigest = 'sha512';

export type WorkspaceRoleName = 'OWNER' | 'ADMIN' | 'ACCOUNTANT' | 'VIEWER';
export const workspaceOperationalRoles: WorkspaceRoleName[] = ['OWNER', 'ADMIN', 'ACCOUNTANT'];
export const workspaceManagementRoles: WorkspaceRoleName[] = ['OWNER', 'ADMIN'];

export function hasWorkspaceRole(role: string | null | undefined, roles: WorkspaceRoleName[]) {
  return roles.includes(role as WorkspaceRoleName);
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const hash = pbkdf2Sync(password, salt, passwordIterations, passwordKeyLength, passwordDigest).toString('hex');
  return `pbkdf2:${passwordIterations}:${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash?: string | null) {
  if (!storedHash) return false;
  const [scheme, iterationsRaw, salt, hash] = storedHash.split(':');
  if (scheme !== 'pbkdf2' || !iterationsRaw || !salt || !hash) return false;
  const iterations = Number(iterationsRaw);
  if (!Number.isInteger(iterations) || iterations <= 0) return false;
  const candidate = pbkdf2Sync(password, salt, iterations, passwordKeyLength, passwordDigest);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === candidate.length && timingSafeEqual(candidate, expected);
}

function tokenHash(token: string, area: SessionArea) {
  // Keep existing app sessions valid. Old shared sessions cannot become admin sessions.
  if (area === 'admin') return createHash('sha256').update('admin:').update(token).digest('hex');
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId: number, workspaceId: number | null, area: SessionArea = 'app') {
  const {name, path} = sessionCookies[area];
  if (area === 'admin') workspaceId = null;
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + sessionTtlDays);

  const currentMembership = workspaceId ? await prisma.workspaceMember.findUnique({
    where:{workspaceId_userId:{workspaceId,userId}},select:{accessProfileId:true,allowedCompanyIds:true}
  }) : null;
  const activeCompany = workspaceId ? await prisma.company.findFirst({
    where: {workspaceId, isActive: true, ...(currentMembership?.accessProfileId != null
      ? {id:{in:currentMembership.allowedCompanyIds}} : {})},
    orderBy: [{isDefault: 'desc'}, {id: 'asc'}]
  }) : null;
  await prisma.authSession.create({
    data: {
      tokenHash: tokenHash(token, area),
      userId,
      workspaceId: workspaceId ?? null,
      activeCompanyId: activeCompany?.id ?? null,
      expiresAt
    }
  });

  const cookieStore = await cookies();
  cookieStore.set(name, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path,
    maxAge: sessionTtlSeconds,
    expires: expiresAt
  });
}

export async function destroyCurrentSession(area: SessionArea = 'app') {
  const {name, path} = sessionCookies[area];
  const cookieStore = await cookies();
  const tokens = cookieStore.getAll(name).map(cookie => cookie.value).filter(Boolean);
  if (tokens.length) {
    await prisma.authSession.deleteMany({ where: { tokenHash: { in: tokens.map(token => tokenHash(token, area)) } } });
  }
  cookieStore.set(name, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path,
    maxAge: 0,
    expires: new Date(0)
  });
}

async function readSession(area: SessionArea) {
  const {name} = sessionCookies[area];
  const cookieStore = await cookies();
  const tokens = Array.from(new Set(cookieStore.getAll(name).map(cookie => cookie.value).filter(Boolean)));
  if (!tokens.length) return null;

  const sessions = await prisma.authSession.findMany({
    where: { tokenHash: { in: tokens.map(token => tokenHash(token, area)) } },
    include: {
      user: true
    }
  });
  const now = new Date();
  const expiredSessionIds = sessions.filter(item => item.expiresAt <= now).map(item => item.id);
  if (expiredSessionIds.length) {
    await prisma.authSession.deleteMany({ where: { id: { in: expiredSessionIds } } });
  }
  const session = sessions.find(item =>
    item.expiresAt > now
    && item.user.isSystemAdmin === (area === 'admin')
    && item.user.isActive
    && Boolean(item.user.emailVerifiedAt || item.user.googleEmailVerified)
  );

  return session ?? null;
}

export function getAdminSession() {
  return readSession('admin');
}

export async function getCurrentSession() {
  const session = await readSession('app');
  if (!session) return null;

  const memberships = await prisma.workspaceMember.findMany({
    where: { userId: session.userId },
    include: { workspace: true, accessProfile: true },
    orderBy: { id: 'asc' }
  });
  const currentMembership = memberships.find(membership => membership.workspaceId === session.workspaceId) ?? memberships[0] ?? null;
  const workspaceId = currentMembership?.workspaceId ?? null;
  const companies = workspaceId ? await prisma.company.findMany({
    where: {workspaceId, isActive: true, ...(currentMembership?.accessProfileId != null
      ? {id:{in:currentMembership.allowedCompanyIds}} : {})},
    orderBy: [{isDefault: 'desc'}, {name: 'asc'}, {id: 'asc'}]
  }) : [];
  const activeCompany = companies.find(company => company.id === session.activeCompanyId) ?? companies[0] ?? null;
  if (session.activeCompanyId !== (activeCompany?.id ?? null) || workspaceId!==session.workspaceId) {
    // A concurrent workspace switch must win over the old page resolving its company.
    await prisma.authSession.updateMany({where:{id:session.id,workspaceId:session.workspaceId,activeCompanyId:session.activeCompanyId},
      data:{workspaceId,activeCompanyId:activeCompany?.id ?? null}});
  }

  return {
    session,
    user: session.user,
    workspace: currentMembership?.workspace ?? null,
    membership: currentMembership,
    memberships,
    company: activeCompany,
    companies
  };
}

export async function requireSession(nextPath = '/') {
  const current = await getCurrentSession();
  if (!current) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return current;
}

export async function requireWorkspace(nextPath = '/') {
  const current = await requireSession(nextPath);
  if (!current.workspace || !current.membership) redirect('/account/workspace');
  if (current.membership.accessProfileId != null) {
    if (!current.company) redirect('/area/unavailable');
    if (!allowedPage(current.membership, nextPath)) redirect('/area');
  }
  if (!current.company) redirect('/settings/company-settings');
  return {
    ...current,
    workspace: current.workspace,
    membership: current.membership,
    company: current.company
  };
}

async function workspaceContext() {
  const current = await getCurrentSession();
  if (!current?.workspace || !current.membership || !current.company) return null;
  return {
    ...current,
    workspace: current.workspace,
    membership: current.membership,
    company: current.company
  };
}

export async function getWorkspaceContext(grant?: Grant | ReceiptOperation | 'trackingManage' | 'trackingSupplierLookup' | 'switchCompany') {
  const current = await workspaceContext();
  if (current && current.membership.accessProfileId != null && grant !== 'switchCompany' && !allows(current.membership, grant)) return null;
  return current;
}

export async function getWorkspaceApiAccess(roles: WorkspaceRoleName[], grant?: Grant | ReceiptOperation | 'trackingManage') {
  const current = await workspaceContext();
  if (!current) {
    return {
      ok: false as const,
      status: 401 as const,
      error: 'Autenticazione richiesta'
    };
  }
  if (current.membership.accessProfileId != null ? !allows(current.membership, grant) : !hasWorkspaceRole(current.membership.role, roles)) {
    return {
      ok: false as const,
      status: 403 as const,
      error: 'Permessi insufficienti'
    };
  }
  return {
    ok: true as const,
    current
  };
}

export async function requireWorkspaceRole(roles: WorkspaceRoleName[], nextPath = '/admin', operation?: Grant) {
  const current = await requireWorkspace(nextPath);
  if (current.membership.accessProfileId != null) {
    if (operation && !allows(current.membership, operation)) redirect('/area');
    // requireWorkspace already checked the exact settings page. Tracking editors need a write grant.
    if (!nextPath.startsWith('/settings/') && nextPath !== '/product-trackings/new' &&
      !(nextPath === '/product-trackings' && allows(current.membership, 'trackingEdit'))) redirect('/area');
  } else if (!hasWorkspaceRole(current.membership.role, roles)) redirect('/account/workspace');
  return current;
}

export async function requireSystemAdmin(nextPath = '/admin') {
  const session = await getAdminSession();
  if (!session) redirect(`/admin/login?next=${encodeURIComponent(nextPath)}`);
  return {session, user: session.user};
}

export function canManageUsers(role?: string | null) {
  return role === 'OWNER' || role === 'ADMIN';
}
