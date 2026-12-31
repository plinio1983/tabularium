import {createTranslator} from 'next-intl';
import {languages, resolveLanguage} from './config';

// Email recipients and newly created users can have a different language from the sender.
export async function authTranslator(preference?: string | null) {
  const language = resolveLanguage(preference);
  const auth = (await import(`../messages/${language}/auth.json`)).default;
  return createTranslator({locale: languages[language].locale, messages: {auth}, namespace: 'auth'});
}
