export const companyUsageSelect = {
  expenses: true, incomes: true, recurringExpenses: true, recurringIncomes: true,
  employees: true, revenues: true, notifications: true
} as const;

export type CompanyUsage = Record<keyof typeof companyUsageSelect, number>;

export const companyUsageLabels: Record<keyof CompanyUsage, string> = {
    expenses: 'spese', incomes: 'entrate', recurringExpenses: 'spese ricorrenti',
    recurringIncomes: 'entrate ricorrenti', employees: 'dipendenti', revenues: 'riepiloghi mensili', notifications: 'notifiche'
};

export function companyUsageSummary(counts: CompanyUsage, labels = companyUsageLabels) {
  return (Object.keys(companyUsageLabels) as Array<keyof CompanyUsage>)
    .filter(key => counts[key] > 0).map(key => `${counts[key]} ${labels[key]}`).join(' · ');
}
