import {cookies} from 'next/headers';
import {languageCookie, resolveLanguage, type Language} from './config';

export async function preferredLanguage(accountLanguage?: string | null) {
  return resolveLanguage(accountLanguage, (await cookies()).get(languageCookie)?.value);
}

export async function rememberLanguage(language: Language) {
  (await cookies()).set(languageCookie, language, {
    path: '/', httpOnly: true, sameSite: 'lax', maxAge: 365 * 24 * 60 * 60
  });
}
