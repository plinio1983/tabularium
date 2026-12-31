import {languages, type Language} from '../i18n/config';
import {exportText} from '../i18n/exports';
import type {ExportData} from './export-data';
import {calendarDateInput, dateInputInTimeZone} from './company-time';
import {weekdayLabel} from './recurring-cadence';
import {movementTypeLabels} from './movement-ledger';

type Cell = string | number | null | undefined;
export type Report = {
  columns: [label: string, width: number, style?: 'money' | 'status'][];
  rows: Cell[][];
  totals?: [label: string, cents: number][];
};

const cadence: Record<string, string> = {
  WEEKLY: 'Settimanale', MONTHLY: 'Mensile', EVERY_2_MONTHS: 'Bimestrale', EVERY_3_MONTHS: 'Trimestrale',
  EVERY_6_MONTHS: 'Semestrale', YEARLY: 'Annuale', EVERY_2_YEARS: 'Biennale',
};
function schedule(language: Language, code: string, day: number | null, month: number | null) {
  if (code === 'WEEKLY') return weekdayLabel(day, languages[language].locale);
  return day ? month ? `${day}/${month}` : `${exportText(language)('Giorno')} ${day}` : '';
}
const cents = (value: unknown) => Math.round(Number(value) * 100);
export const italianDate = (iso: string) => iso.split('-').reverse().join('/');
const date = (value: Date | null) => italianDate(calendarDateInput(value));
const party = (r: Extract<ExportData, {entity: 'expenses' | 'recurring-expenses'}>['records'][number]) =>
  r.employee ? `${r.employee.firstName} ${r.employee.lastName}` : r.supplier?.businessName ?? r.merchant;

export function exportReport(data: ExportData, today: string, zone: string, language: Language = 'it'): Report {
  const t = exportText(language);
  const euro = new Intl.NumberFormat(languages[language].locale, {style: 'currency', currency: 'EUR'});
  switch (data.entity) {
    case 'expenses':
    case 'incomes': {
      const expense = data.entity === 'expenses';
      let total = 0, settled = 0, outstanding = 0;
      const rows = data.records.map(r => {
        const amount = cents(r.amount);
        const paid = ('payments' in r ? r.payments : r.credits).reduce((sum, p) => sum + cents(p.amount), 0);
        const residual = Math.max(0, amount - paid);
        total += amount;
        settled += paid;
        outstanding += residual;
        const status = !residual ? (expense ? t('Pagato') : t('Accreditato'))
          : r.dueDate && calendarDateInput(r.dueDate) < today ? t('Scaduto')
          : paid ? t('Parziale') : t('In attesa');
        let description = r.description;
        if ('payments' in r && r.invoiceStatus === 'PARZIALE') {
          const invoice = r.invoicedAmount == null ? t('Fatturato parzialmente · Importo non indicato')
            : `${t('Fatturato')} ${euro.format(Number(r.invoicedAmount))} · ${t('Da fatturare')} ${euro.format((amount - cents(r.invoicedAmount)) / 100)}`;
          description = [description, invoice].filter(Boolean).join(' · ');
        }
        const details = 'payments' in r
          ? [date(r.receivedDate), party(r), description, r.category?.name]
          : [date(r.orderDate ?? r.creditDate), r.customer?.businessName, r.proformaNumber ? [r.proformaNumber, r.description].filter(Boolean).join(" · ") : r.description, r.salesChannelRef.name];
        return [...details, date(r.dueDate), amount, paid, residual, status];
      });
      return {
        columns: [[t('Data'), 57], [expense ? t('Fornitore / dipendente') : t('Cliente'), 111], [t('Descrizione'), 129],
          [expense ? t('Categoria') : t('Canale'), 79], [t('Scadenza'), 57], [t('Importo'), 85, 'money'],
          [expense ? t('Pagato') : t('Accreditato'), 85, 'money'], [t('Residuo'), 85, 'money'], [t('Stato'), 68, 'status']],
        totals: [[expense ? t('Totale spese') : t('Totale entrate'), total], [expense ? t('Pagato') : t('Accreditato'), settled], [t('Residuo'), outstanding]],
        rows,
      };
    }
    case 'recurring-expenses':
    case 'recurring-incomes': {
      const expense = data.entity === 'recurring-expenses';
      return {
        columns: [[t('Inizio'), 65], [expense ? t('Fornitore / dipendente') : t('Cliente'), 130], [t('Descrizione'), 155],
          [expense ? t('Categoria') : t('Canale'), 105], [t('Cadenza'), 85], [expense ? t('Scadenza') : t('Accredito'), 75], [t('Importo'), 95, 'money'], [t('Stato'), 65, 'status']],
        rows: data.records.map(r => [
          date(r.startDate), 'merchant' in r ? party(r) : r.customer?.businessName, r.description,
          'merchant' in r ? r.category?.name : r.salesChannel.name, t(cadence[r.cadence] ?? r.cadence),
          'merchant' in r ? schedule(language, r.cadence, r.dueDay, r.dueMonth) : schedule(language, r.cadence, r.creditDay, r.creditMonth),
          cents(r.amount), r.archivedAt ? t('Archiviata') : r.isActive ? t('Attiva') : t('Inattiva'),
        ]),
      };
    }
    case 'clients':
    case 'suppliers':
      return {
        columns: [[t('Ragione sociale'), 170], ['Alias', 90], [t('Partita IVA'), 80], ['Email', 160], ['PEC', 155], [data.entity === 'clients' ? t('Canale') : t('Categoria'), 120]],
        rows: data.records.map(r => [r.businessName, r.alias, r.vatNumber, r.email, r.pec,
          'defaultSalesChannel' in r ? r.defaultSalesChannel?.name : r.defaultExpenseCategory?.name]),
      };
    case 'employees':
      return {
        columns: [[t('Cognome'), 120], [t('Nome'), 112], [t('Matricola'), 75], ['Email', 170], [t('Telefono'), 110], [t('Assunzione'), 85], [t('Stato'), 75, 'status']],
        rows: data.records.map(r => [r.lastName, r.firstName, r.employeeCode, r.email, r.phone, date(r.hiredAt), r.status === 'ACTIVE' ? t('Attivo') : t('Inattivo')]),
      };
    case 'receipts':
      return {
        columns: [[t('Data'), 65], [t('Descrizione'), 175], [t('Canale'), 115], [t('Metodo'), 105], [t('Banca'), 115], [t('Categoria'), 102], [t('Importo'), 95, 'money']],
        rows: data.records.map(r => [r.creditDate && italianDate(dateInputInTimeZone(zone, r.creditDate)), r.description, r.salesChannelRef.name,
          r.paymentMethodRef.name, r.creditBank.name, r.incomeCategory.name, cents(r.amount)]),
        totals: [[t('Totale scontrini'), data.records.reduce((sum, r) => sum + cents(r.amount), 0)]],
      };
    case 'payments':
    case 'credits':
      return {
        columns: [[t('Data'), 60], [data.entity === 'payments' ? t('Beneficiario') : t('Cliente / canale'), 125], [t('Descrizione'), 150],
          [t('Tipo'), 85], [t('Rif.'), 55], [t('Metodo'), 92], [t('Banca'), 112], [t('Importo'), 95, 'money']],
        rows: data.records.map(r => [r.date && italianDate(dateInputInTimeZone(zone, r.date)), r.party, r.description,
          t(movementTypeLabels[r.type] ?? r.type), r.documentId, r.method, r.bank, cents(r.amount)]),
        totals: [[t('Totale'), data.records.reduce((sum, r) => sum + cents(r.amount), 0)]],
      };
  }
}
