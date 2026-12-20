const receivedInvoiceStatuses = new Set(['RICEVUTA', 'INVIATA_SDI']);
const notExpectedInvoiceStatuses = new Set(['NON_PREVISTA']);

export function isExpenseInvoiceReceived(expense: {isDeclared: boolean; invoiceStatus?: unknown; expenseType?: unknown}) {
  if (expense.expenseType === 'VAT_SETTLEMENT' || expense.expenseType === 'TAX_CONTRIBUTION' || expense.expenseType === 'PAYROLL') return false;
  return expense.isDeclared && receivedInvoiceStatuses.has(String(expense.invoiceStatus));
}

export const emittableExpenseInvoiceStatuses = ['IN_ATTESA', 'PARZIALE', 'CONTESTAZIONE'] as const;

export function canMarkExpenseInvoiceEmitted(expense: {expenseType: string; isDeclared: boolean; invoiceStatus: string}) {
  return expense.expenseType === 'STANDARD'
    && expense.isDeclared
    && emittableExpenseInvoiceStatuses.some(status => status === expense.invoiceStatus);
}

export function isExpenseInvoiceNotReceived(expense: { isDeclared: boolean; invoiceStatus?: unknown; expenseType?: unknown }) {
  if (expense.expenseType === 'VAT_SETTLEMENT' || expense.expenseType === 'TAX_CONTRIBUTION' || expense.expenseType === 'PAYROLL') return false;
  const invoiceStatus = String(expense.invoiceStatus);
  return expense.isDeclared && !notExpectedInvoiceStatuses.has(invoiceStatus) && !receivedInvoiceStatuses.has(invoiceStatus);
}

export const partialInvoiceError = 'Inserisci un importo fattura maggiore di zero e inferiore al totale della spesa.';

export function partialInvoiceAmount(value: string | number | null | undefined, total: number): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim().replace(',', '.');
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return cents > 0 && cents < Math.round(total * 100) ? cents / 100 : null;
}

export function remainingToInvoice(total: number, invoiced: number): number {
  return (Math.round(total * 100) - Math.round(invoiced * 100)) / 100;
}
