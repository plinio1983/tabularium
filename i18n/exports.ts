import it from '../messages/it/exports.json';
import en from '../messages/en/exports.json';
import {defaultLanguage, type Language} from './config';

const catalogs: Record<Language, typeof it> = {it, en};
const keys = Object.keys(it) as (keyof typeof it)[];
const labels = new Map(keys.map(key => [it[key], key]));

// Only pass static report labels, never descriptions, names or other user data.
export function exportText(language: Language = defaultLanguage) {
  return (label: string) => {
    const key = labels.get(label);
    return key ? catalogs[language][key] : label;
  };
}

export function receiptExportError(message: string, language: Language) {
  const match = /^Scontrino #(\d+):/.exec(message);
  if (!match) return message;
  for (const key of ['invalidReceipt', 'invalidCredit'] as const) {
    if (message === it[key].replace('{id}', match[1])) return catalogs[language][key].replace('{id}', match[1]);
  }
  return message;
}

export const selectionLimit = (limit: number, language: Language) =>
  catalogs[language].maxSelection.replace('{limit}', String(limit));
