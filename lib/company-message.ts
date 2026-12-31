import type {useTranslations} from 'next-intl';

type SettingsTranslator = ReturnType<typeof useTranslations<'settings'>>;

// Profile validation and server actions share the same Italian diagnostics.
const messages = new Map<string, Parameters<SettingsTranslator>[0]>([
  ['La società in uso o i suoi dati sono cambiati. Ricarica la pagina prima di modificare.', 'companyChanged'],
  ['Controlla i dati inseriti e la lunghezza dei campi.', 'companyInvalid'],
  ['Metodo di accredito non disponibile.', 'methodUnavailable'],
  ['Controlla email e PEC.', 'companyEmail'],
  ['Inserisci il nome breve.', 'companyShortName'],
  ['Controlla il sito web.', 'companyWebsite'],
  ['La sede legale supera i 240 caratteri.', 'companyAddressLength'],
  ['Seleziona un metodo di accredito.', 'methodRequired'],
  ['Il nome supera gli 80 caratteri.', 'methodNameLength'],
  ['Le note superano i 500 caratteri.', 'methodNotesLength'],
  ['Inserisci un’etichetta di massimo 80 caratteri.', 'fieldLabelLength'],
  ['Inserisci un valore di massimo 500 caratteri.', 'fieldValueLength'],
  ['Controlla l’IBAN.', 'invalidIban'],
  ['Controlla il BIC/SWIFT.', 'invalidBic'],
  ['Controlla l’indirizzo email.', 'invalidEmail'],
  ['Inserisci almeno un’informazione per metodo.', 'requiredField'],
  ['Questo metodo è già presente con gli stessi dati.', 'duplicateMethod'],
]);

export function companyMessage(message: string, tr: SettingsTranslator) {
  const key = messages.get(message);
  if (key) return tr(key);
  const site = /^Inserisci nome e indirizzo della sede aggiuntiva (\d+) oppure rimuovila\.$/.exec(message);
  return site ? tr('locationIncomplete', {index: site[1]}) : message;
}
