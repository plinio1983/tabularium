import type {RecordTranslator} from '@/i18n/record-status';

export function bulkConfirmationContent(tr: RecordTranslator, action: string, count: number, excluded = 0) {
  if (action === 'invalid_invoice') return {
    title: tr('actionUnavailable'), message: tr('invalidInvoiceSelection'),
    confirmLabel: tr('understood'), destructive: false,
  };
  const subject = tr('selectedExpensesCount', {count});
  if (action === 'invoice_emitted' && excluded > 0) return {
    title: tr('mixedExpenses'),
    message: tr('mixedInvoiceSelection', {total: count + excluded, count, excluded}),
    confirmLabel: tr('confirmExpenses', {count}), destructive: false,
  };
  if (action === 'delete') return {
    title: tr('deleteExpenses'), message: tr('deleteSelection', {subject}),
    confirmLabel: tr('deleteExpensesCount', {count}), destructive: true,
  };
  if (action === 'invoice_emitted') return {
    title: tr('invoiceIssued'), message: tr('invoiceSelection', {subject}),
    confirmLabel: tr('confirm'), destructive: false,
  };
  if (action === 'export_search') return {
    title: tr('exportData'), message: tr('exportSearch'),
    confirmLabel: tr('exportResults'), destructive: false,
  };
  if (action === 'export_csv') return {
    title: tr('exportData'), message: tr('exportSelection', {subject}),
    confirmLabel: tr('export'), destructive: false,
  };
  return {
    title: tr('confirmOperation'), message: tr('confirmSelection', {subject}),
    confirmLabel: tr('confirm'), destructive: false,
  };
}
