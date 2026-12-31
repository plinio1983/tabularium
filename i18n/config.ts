export const languages = {
  it: {flag: '🇮🇹', name: 'Italiano', locale: 'it-IT'},
  en: {flag: '🇬🇧', name: 'English', locale: 'en-GB'},
} as const;
export type Language = keyof typeof languages;
export const defaultLanguage: Language = 'it';
export const languageCookie = 'tabularium-language';

export function availableLanguages(enabled = process.env.ENABLE_MULTILINGUAL
  ? process.env.ENABLE_MULTILINGUAL === 'true'
  : process.env.NODE_ENV !== 'production'): Language[] {
  return enabled ? Object.keys(languages) as Language[] : [defaultLanguage];
}

export function isAvailableLanguage(value: unknown): value is Language {
  return availableLanguages().some(code => code === value);
}

export function resolveLanguage(preference?: string | null, cookie?: string): Language {
  const language = preference ?? cookie;
  return isAvailableLanguage(language) ? language : defaultLanguage;
}
