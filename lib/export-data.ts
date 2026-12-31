import type {Language} from '../i18n/config';
import type {Prisma} from '@/generated/prisma/client';
import type {expensesCsv, incomesCsv} from './record-csv-export';
import type {clientsCsv, employeesCsv, suppliersCsv} from './entity-csv-export';
import type {receiptToCsvRow} from './receipt-import';
import type {Movement} from './movement-ledger-data';
import {createCsv, csvDecimal} from './csv-export';

export const recurringExpenseInclude = {supplier: true, category: true, paymentMethod: true, bank: true, employee: true, taxAuthority: true} as const;
export const recurringIncomeInclude = {customer: true, salesChannel: true, paymentMethod: true, bank: true, incomeCategory: true} as const;
type Records = {
  expenses: Parameters<typeof expensesCsv>[0];
  incomes: Parameters<typeof incomesCsv>[0];
  suppliers: Parameters<typeof suppliersCsv>[0];
  clients: Parameters<typeof clientsCsv>[0];
  employees: Parameters<typeof employeesCsv>[0];
  receipts: Parameters<typeof receiptToCsvRow>[0][];
  payments: Movement[];
  credits: Movement[];
  'recurring-expenses': Prisma.RecurringExpenseGetPayload<{include: typeof recurringExpenseInclude}>[];
  'recurring-incomes': Prisma.RecurringIncomeGetPayload<{include: typeof recurringIncomeInclude}>[];
};

export type ExportData = {[K in keyof Records]: {entity: K; records: Records[K]; count: number; period?: string[]; readonly csv: string; csvFor(language: Language): string}}[keyof Records];

// Materialize CSV only when requested. PDF and count use the same filtered records.
export function exportSet<K extends keyof Records>(entity: K, records: Records[K], serialize: (rows: Records[K], language: Language) => string, period?: string[]) {
  return {entity, records, period, count: records.length, get csv() {return serialize(records, 'it');}, csvFor(language: Language) {return serialize(records, language);}};
}


export function recurringExpensesCsv(records: Records['recurring-expenses'], language: Language = 'it') {
  const decimal = csvDecimal(language);
  return createCsv(
    ['ID', 'Data inizio', 'Cadenza', 'Giorno scadenza', 'Mese scadenza', 'Generazione spesa', 'Fornitore', 'Descrizione', 'Categoria', 'Importo', 'IVA %', 'Fiscale', 'Fattura elettronica', 'Periodo fatturazione', 'Pagamento automatico', 'Metodo pagamento', 'Banca', 'Attiva', 'Note'],
    records.map(r => [r.id, r.startDate, r.cadence, r.dueDay, r.dueMonth, r.generationTiming, r.supplier?.businessName ?? r.merchant,
      r.description, r.category?.name, decimal(r.amount), decimal(r.vatRate), r.isDeclared, r.hasElectronicInvoice,
      r.billingPeriodMode, r.isAutomaticPayment, r.paymentMethod?.name, r.bank?.name, r.isActive, r.notes]),
    language
  );
}

export function recurringIncomesCsv(records: Records['recurring-incomes'], language: Language = 'it') {
  const decimal = csvDecimal(language);
  return createCsv(
    ['ID', 'Data inizio', 'Data fine', 'Cadenza', 'Giorno accredito', 'Mese accredito', 'Cliente', 'Descrizione', 'Categoria', 'Canale di vendita', 'Importo', 'IVA %', 'Fiscale', 'Periodo fatturazione', 'Accredito automatico', 'Metodo pagamento', 'Banca', 'Attiva', 'Note'],
    records.map(r => [r.id, r.startDate, r.endDate, r.cadence, r.creditDay, r.creditMonth, r.customer?.businessName,
      r.description, r.incomeCategory.name, r.salesChannel.name, decimal(r.amount), decimal(r.vatRate), r.isFiscal,
      r.billingPeriodMode, r.isAutomaticCredit, r.paymentMethod?.name, r.bank?.name, r.isActive, r.notes]),
    language
  );
}
