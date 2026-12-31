import type {useTranslations} from 'next-intl';

export type RecordTranslator = ReturnType<typeof useTranslations<'records'>>;

const statusKeys = {
  DA_PAGARE: 'unpaid', COMPLETATO: 'completed', PAGATO_PARZIALMENTE: 'partial',
  IN_ATTESA: 'waiting', CONTESTAZIONE: 'dispute', RICEVUTA: 'issued', EMESSA: 'issued',
  INVIATA_SDI: 'issued', NON_INVIATA: 'notSent', PARZIALE: 'partial',
  DA_ACCREDITARE: 'outstanding2', ACCREDITATO: 'received2', SCADUTO: 'overdueBadge'
} as const;

export function statusText(status: string | null | undefined, tr: RecordTranslator) {
  const key = statusKeys[status as keyof typeof statusKeys];
  return key ? tr(key) : '';
}
