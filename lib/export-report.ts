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
function schedule(code: string, day: number | null, month: number | null) {
  if (code === 'WEEKLY') return weekdayLabel(day);
  return day ? month ? `${day}/${month}` : `Giorno ${day}` : '';
}
const euro = new Intl.NumberFormat('it-IT', {style: 'currency', currency: 'EUR'});
const cents = (value: unknown) => Math.round(Number(value) * 100);
export const italianDate = (iso: string) => iso.split('-').reverse().join('/');
const date = (value: Date | null) => italianDate(calendarDateInput(value));
const party = (r: Extract<ExportData, {entity: 'expenses' | 'recurring-expenses'}>['records'][number]) =>
  r.employee ? `${r.employee.firstName} ${r.employee.lastName}` : r.supplier?.businessName ?? r.merchant;

export function exportReport(data: ExportData, today: string, zone: string): Report {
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
        const status = !residual ? (expense ? 'Pagato' : 'Accreditato')
          : r.dueDate && calendarDateInput(r.dueDate) < today ? 'Scaduto'
          : paid ? 'Parziale' : 'In attesa';
        let description = r.description;
        if ('payments' in r && r.invoiceStatus === 'PARZIALE') {
          const invoice = r.invoicedAmount == null ? 'Fatturato parzialmente · Importo non indicato'
            : `Fatturato ${euro.format(Number(r.invoicedAmount))} · Da fatturare ${euro.format((amount - cents(r.invoicedAmount)) / 100)}`;
          description = [description, invoice].filter(Boolean).join(' · ');
        }
        const details = 'payments' in r
          ? [date(r.receivedDate), party(r), description, r.category?.name]
          : [date(r.orderDate ?? r.creditDate), r.customer?.businessName, r.proformaNumber ? [r.proformaNumber, r.description].filter(Boolean).join(" · ") : r.description, r.salesChannelRef.name];
        return [...details, date(r.dueDate), amount, paid, residual, status];
      });
      return {
        columns: [['Data', 57], [expense ? 'Fornitore / dipendente' : 'Cliente', 111], ['Descrizione', 129],
          [expense ? 'Categoria' : 'Canale', 79], ['Scadenza', 57], ['Importo', 85, 'money'],
          [expense ? 'Pagato' : 'Accreditato', 85, 'money'], ['Residuo', 85, 'money'], ['Stato', 68, 'status']],
        totals: [[expense ? 'Totale spese' : 'Totale incassi', total], [expense ? 'Pagato' : 'Accreditato', settled], ['Residuo', outstanding]],
        rows,
      };
    }
    case 'recurring-expenses':
    case 'recurring-incomes': {
      const expense = data.entity === 'recurring-expenses';
      return {
        columns: [['Inizio', 65], [expense ? 'Fornitore / dipendente' : 'Cliente', 130], ['Descrizione', 155],
          [expense ? 'Categoria' : 'Canale', 105], ['Cadenza', 85], [expense ? 'Scadenza' : 'Accredito', 75], ['Importo', 95, 'money'], ['Stato', 65, 'status']],
        rows: data.records.map(r => [
          date(r.startDate), 'merchant' in r ? party(r) : r.customer?.businessName, r.description,
          'merchant' in r ? r.category?.name : r.salesChannel.name, cadence[r.cadence] ?? r.cadence,
          'merchant' in r ? schedule(r.cadence, r.dueDay, r.dueMonth) : schedule(r.cadence, r.creditDay, r.creditMonth),
          cents(r.amount), r.archivedAt ? 'Archiviata' : r.isActive ? 'Attiva' : 'Inattiva',
        ]),
      };
    }
    case 'clients':
    case 'suppliers':
      return {
        columns: [['Ragione sociale', 170], ['Alias', 90], ['Partita IVA', 80], ['Email', 160], ['PEC', 155], [data.entity === 'clients' ? 'Canale' : 'Categoria', 120]],
        rows: data.records.map(r => [r.businessName, r.alias, r.vatNumber, r.email, r.pec,
          'defaultSalesChannel' in r ? r.defaultSalesChannel?.name : r.defaultExpenseCategory?.name]),
      };
    case 'employees':
      return {
        columns: [['Cognome', 120], ['Nome', 112], ['Matricola', 75], ['Email', 170], ['Telefono', 110], ['Assunzione', 85], ['Stato', 75, 'status']],
        rows: data.records.map(r => [r.lastName, r.firstName, r.employeeCode, r.email, r.phone, date(r.hiredAt), r.status === 'ACTIVE' ? 'Attivo' : 'Inattivo']),
      };
    case 'receipts':
      return {
        columns: [['Data', 65], ['Descrizione', 175], ['Canale', 115], ['Metodo', 105], ['Banca', 115], ['Categoria', 102], ['Importo', 95, 'money']],
        rows: data.records.map(r => [r.creditDate && italianDate(dateInputInTimeZone(zone, r.creditDate)), r.description, r.salesChannelRef.name,
          r.paymentMethodRef.name, r.creditBank.name, r.incomeCategory.name, cents(r.amount)]),
        totals: [['Totale scontrini', data.records.reduce((sum, r) => sum + cents(r.amount), 0)]],
      };
    case 'payments':
    case 'credits':
      return {
        columns: [['Data', 60], [data.entity === 'payments' ? 'Beneficiario' : 'Cliente / canale', 125], ['Descrizione', 150],
          ['Tipo', 85], ['Rif.', 55], ['Metodo', 92], ['Banca', 112], ['Importo', 95, 'money']],
        rows: data.records.map(r => [r.date && italianDate(dateInputInTimeZone(zone, r.date)), r.party, r.description,
          movementTypeLabels[r.type] ?? r.type, r.documentId, r.method, r.bank, cents(r.amount)]),
        totals: [['Totale', data.records.reduce((sum, r) => sum + cents(r.amount), 0)]],
      };
  }
}
