'use server';

import {isAvailableLanguage} from '@/i18n/config';
import {rememberLanguage} from '@/i18n/preference';
import {requireSystemAdmin} from '@/lib/auth';
import {prisma} from '@/lib/prisma';

export async function changeLanguage(language: string, saveAdminPreference: boolean) {
  if (!isAvailableLanguage(language)) return;
  if (saveAdminPreference) {
    const {user} = await requireSystemAdmin();
    await prisma.user.update({where: {id: user.id}, data: {language}});
  }
  await rememberLanguage(language);
}
