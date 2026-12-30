export const exportLabels = {
  expenses: 'Spese', incomes: 'Entrate', suppliers: 'Fornitori', clients: 'Clienti', employees: 'Dipendenti',
  'recurring-expenses': 'Spese ricorrenti', 'recurring-incomes': 'Entrate ricorrenti',
  receipts: 'Scontrini', payments: 'Pagamenti', credits: 'Accrediti',
} as const;

export const exportErrors: Record<string, string> = {
  export_failed: 'Esportazione non completata. Riprova.',
  export_empty: 'Nessun risultato da esportare.',
  export_limit: 'Troppi risultati. Restringi i filtri e riprova.',
};
