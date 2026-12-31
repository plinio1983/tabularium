import {exportText} from '../i18n/exports';
import type {Language} from '../i18n/config';
import {proformaRates} from './proforma';
import {remainingToInvoice} from './expense-invoice';
import {existingReceiptLines} from './cash-register-lines';
import type {Prisma} from '@/generated/prisma/client';
import {createCsv, csvDecimal} from './csv-export';

export const incomesCsvInclude = { receiptLines: {orderBy: {position: 'asc'}}, customer: true, salesChannelRef: true, paymentMethodRef: true, creditBank: true, credits: {include: {paymentMethod: true, bank: true}, orderBy: {creditDate: 'asc'}} } as const satisfies Prisma.IncomeInclude;

type IncomeCsvRecord = Prisma.IncomeGetPayload<{include: typeof incomesCsvInclude}>;

function creditTotals(record: IncomeCsvRecord, decimal: ReturnType<typeof csvDecimal>) {
  const credited = record.credits.reduce((sum, credit) => sum + Math.round(Number(credit.amount) * 100), 0);
  const remaining = Math.max(0, Math.round(Number(record.amount) * 100) - credited);
  return [decimal((credited / 100).toFixed(2)), decimal((remaining / 100).toFixed(2))];
}

export function incomesCsv(records: IncomeCsvRecord[], language: Language = 'it') {
    const decimal = csvDecimal(language);
    const t = exportText(language);
    return createCsv(
      ['ID', 'Data ordine', 'Data scadenza', 'Data ultimo accredito', 'Periodo contabile', 'Cliente', 'Descrizione', 'Canale di vendita', 'Importo', 'IVA %', 'Fiscale', 'Stato fattura', 'Accreditato', 'Totale accreditato', 'Residuo', 'Accrediti', 'Tipo', 'Note', 'Importi scontrino (JSON)', 'Numero proforma', 'Voci proforma (JSON)'],
      records.map(record => [
        record.id, record.orderDate, record.dueDate, record.creditDate, `${record.billingYear}-${String(record.billingMonth).padStart(2, '0')}`,
        record.customer?.businessName, record.description, record.salesChannelRef.name,
        decimal(record.amount), record.proforma ? proformaRates(record.proforma).join(' / ') : decimal(record.vatRate), record.isFiscal, record.invoiceStatus && t(record.invoiceStatus), record.isCredited,
        ...creditTotals(record, decimal),
        record.credits.map(credit => [credit.creditDate.toISOString().slice(0, 10), credit.paymentMethod.name, credit.bank.name, decimal(credit.amount)].join(' | ')).join(' ; '),
        record.incomeType, record.notes, record.incomeType === 'CASH_REGISTER' ? JSON.stringify(existingReceiptLines(record)) : '',
        record.proformaNumber, record.proforma ? JSON.stringify(record.proforma) : ''
      ]),
      language
    );
}

export const expensesCsvInclude = {
        supplier: true,
        employee: true,
        category: true,
        payments: { include: { paymentMethod: true, bank: true }, orderBy: { paymentDate: 'asc' } }
      } as const satisfies Prisma.ExpenseInclude;

type ExpenseCsvRecord = Prisma.ExpenseGetPayload<{include: typeof expensesCsvInclude}>;

export function expensesCsv(records: ExpenseCsvRecord[], language: Language = 'it') {
    const decimal = csvDecimal(language);
    const t = exportText(language);
    return createCsv(
      ['ID', 'Data riferimento', 'Data scadenza', 'Periodo contabile', 'Periodo lavorato dal', 'Periodo lavorato al', 'Fornitore/Dipendente', 'Matricola dipendente', 'Descrizione', 'Categoria', 'Importo', 'Netto cedolino', 'Compensi extra', 'Lordo cedolino', 'Costo aziendale', 'IVA %', 'Fiscale', 'Fattura elettronica', 'Stato fattura', 'Importo fattura', 'Da fatturare', 'Stato pagamento', 'Importo pagato', 'Pagamenti', 'Tipo', 'Ricorrente', 'Note'],
      records.map(record => [
        record.id, record.receivedDate, record.dueDate, `${record.year}-${String(record.month).padStart(2, '0')}`, record.payrollPeriodStart, record.payrollPeriodEnd,
        record.supplier?.businessName ?? (record.employee ? `${record.employee.lastName} ${record.employee.firstName}` : record.merchant), record.employee?.employeeCode, record.description, record.category?.name, decimal(record.amount), decimal(record.payrollNetAmount), decimal(record.payrollExtraCompensation), decimal(record.payrollGrossAmount), decimal(record.payrollEmployerCost), decimal(record.vatRate),
        record.isDeclared, record.hasElectronicInvoice, record.invoiceStatus && t(record.invoiceStatus),
        decimal(record.invoicedAmount),
        record.invoicedAmount == null ? '' : decimal(remainingToInvoice(Number(record.amount), Number(record.invoicedAmount))),
        t(record.paymentStatus), decimal(record.paidAmount),
        record.payments.map(payment => [
          payment.paymentDate?.toISOString().slice(0, 10) ?? '',
          payment.paymentMethod.name,
          payment.bank?.name ?? '',
          decimal(payment.amount)
        ].join(' | ')).join(' / '),
        record.expenseType, record.isRecurring, record.notes
      ]),
      language
    );
}
