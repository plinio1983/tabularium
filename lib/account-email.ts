import {authTranslator} from '@/i18n/auth';
import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { enqueueEmail } from '@/lib/email';

function appUrl() {
  const value = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!value) throw new Error('APP_URL non configurata');
  return value.replace(/\/$/, '');
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  })[character] || character);
}

type EmailUser = {id: number; email: string; name?: string | null; language: string};

async function sendAccountLink(user: EmailUser, link: string, purpose: 'verification' | 'reset') {
  const t = await authTranslator(user.language);
  const greeting = t('greeting', {name: user.name || user.email});
  const intro = t(`${purpose}Intro`);
  const action = t(`${purpose}Link`);
  const expiry = t(`${purpose}Expiry`);
  const ignore = t(`${purpose}Ignore`);
  await enqueueEmail({
    recipient: user.email,
    subject: t(`${purpose}Subject`),
    textBody: [greeting, intro, action, link, expiry, ignore].join('\n\n'),
    htmlBody: `<p>${escapeHtml(greeting)}</p><p>${escapeHtml(intro)}</p><p><a href="${escapeHtml(link)}">${escapeHtml(action)}</a></p><p>${escapeHtml(expiry)}</p><p>${escapeHtml(ignore)}</p>`
  });
}

export async function issueEmailVerification(user: EmailUser) {
  const token = randomBytes(32).toString('hex');
  await prisma.$transaction([
    prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    prisma.emailVerificationToken.create({
      data: {
        tokenHash: hashToken(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      }
    })
  ]);
  const link = `${appUrl()}/api/auth/verify-email?token=${encodeURIComponent(token)}`;
  await sendAccountLink(user, link, 'verification');
}

export async function consumeEmailVerification(token: string) {
  const now = new Date();
  return prisma.$transaction(async transaction => {
    const verification = await transaction.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true }
    });
    if (!verification || verification.usedAt || verification.expiresAt <= now || !verification.user.isActive) return null;
    await transaction.emailVerificationToken.update({ where: { id: verification.id }, data: { usedAt: now } });
    const user = await transaction.user.update({
      where: { id: verification.userId },
      data: { emailVerifiedAt: now }
    });
    return user;
  });
}

export async function issuePasswordReset(user: EmailUser) {
  const token = randomBytes(32).toString('hex');
  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    prisma.passwordResetToken.create({
      data: {
        tokenHash: hashToken(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + 45 * 60 * 1000)
      }
    })
  ]);
  const link = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  await sendAccountLink(user, link, 'reset');
}

export async function consumePasswordReset(token: string, passwordHash: string) {
  const now = new Date();
  return prisma.$transaction(async transaction => {
    const reset = await transaction.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true }
    });
    if (!reset || reset.usedAt || reset.expiresAt <= now || !reset.user.isActive) return null;
    await transaction.passwordResetToken.update({ where: { id: reset.id }, data: { usedAt: now } });
    await transaction.user.update({
      where: { id: reset.userId },
      data: { passwordHash, emailVerifiedAt: reset.user.emailVerifiedAt || now }
    });
    await transaction.authSession.deleteMany({ where: { userId: reset.userId } });
    await transaction.passwordResetToken.updateMany({
      where: { userId: reset.userId, usedAt: null },
      data: { usedAt: now }
    });
    return reset.user;
  });
}

export async function notifyWorkspaceInvitation(email:string, workspaceName:string) {
  // The link is only navigation. Acceptance requires a verified session for this address.
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) return false;
  const link = appUrl()+'/account/workspace';
  const recipient = await prisma.user.findUnique({where: {email}, select: {language: true}});
  const t = await authTranslator(recipient?.language);
  const intro = t('inviteIntro', {name: workspaceName});
  const notice = t('inviteNotice');
  await enqueueEmail({
    recipient: email,
    subject: t('inviteSubject'),
    textBody: [intro, notice, link].join('\n\n'),
    htmlBody: `<p>${escapeHtml(intro)}</p><p>${escapeHtml(notice)}</p><p><a href="${escapeHtml(link)}">${escapeHtml(t('openInvitations'))}</a></p>`
  });
  return true;
}
