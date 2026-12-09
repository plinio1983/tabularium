export function canMarkExpenseInvoiceReceived(expense: {expenseType?: string | null; isDeclared: boolean; invoiceStatus: string}) {
  return (expense.expenseType ?? 'STANDARD') === 'STANDARD'
    && expense.isDeclared && expense.invoiceStatus !== 'NON_PREVISTA';
}

export function eligibleInvoiceSelection(ids: string[], eligibleIds: string[]) {
  const eligible = new Set(eligibleIds);
  const selected = [...new Set(ids)];
  const included = selected.filter(id => eligible.has(id));
  return {ids: included, excluded: selected.length - included.length};
}
