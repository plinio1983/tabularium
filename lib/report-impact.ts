import {incomeFiscalAmount} from './cash-register-lines';
import type {MonthPeriod} from './month-comparison';
import type {PeriodAnalysisReport} from './report-analysis';

export function impactComparisonPeriods(periods: MonthPeriod[], type: 'month' | 'quarter' | 'year', comparedMonth: MonthPeriod) {
  if (type === 'month') return [comparedMonth];
  return periods.map(({year, month}) => {
    const shifted = month - (type === 'quarter' ? 3 : 12);
    return shifted > 0 ? {year, month: shifted} : {year: year - 1, month: shifted + 12};
  });
}

export type ImpactKind = 'suppliers' | 'employees' | 'customers';
type Movement = {id: number; month: number; amount: number};
export type ImpactRow = {
  id: number; name: string; total: number; previous: number;
  movements: Movement[]; net: number; extra: number;
};
type Exclusion = 'noEmployee' | 'vatPayments' | 'taxesAndContributions' | 'genericCounter' | 'noSupplier' | 'receipts' | 'noCustomer';
export type ImpactGroup = {
  kind: ImpactKind; rows: ImpactRow[]; total: number; base: number;
  excluded: {label: Exclusion; amount: number}[];
};
const cents = (value: unknown) => Math.round(Number(value) * 100);

// Keep amounts in cents through aggregation, including the comparison period.
export function buildReportImpact(report: PeriodAnalysisReport, previous: PeriodAnalysisReport, showEmployees: boolean) {
  const groups = {
    suppliers: new Map<number, ImpactRow>(),
    employees: new Map<number, ImpactRow>(),
    customers: new Map<number, ImpactRow>(),
  };
  const excluded: Record<ImpactKind, Map<Exclusion, number>> = {
    suppliers: new Map(), employees: new Map(), customers: new Map(),
  };
  function collect(source: PeriodAnalysisReport, comparison: boolean) {
    function omit(kind: ImpactKind, label: Exclusion, amount: number) {
      if (!comparison && amount) excluded[kind].set(label, (excluded[kind].get(label) ?? 0) + amount);
    }
    function add(kind: ImpactKind, id: number, name: string, movement: Movement, net = 0, extra = 0) {
      const rows = groups[kind];
      const row = rows.get(id);
      if (comparison) {
        if (row) row.previous += movement.amount;
        return;
      }
      const item: ImpactRow = row ?? {id, name, total: 0, previous: 0, movements: [], net: 0, extra: 0};
      item.total += movement.amount;
      item.net += net;
      item.extra += extra;
      item.movements.push(movement);
      rows.set(id, item);
    }
    for (const expense of source.expenses) {
      const {id, month, supplier, employeeId, employee, expenseType} = expense;
      const amount = cents(expense.amount);
      if (expenseType === 'PAYROLL') {
        if (!showEmployees) continue;
        if (!employeeId) omit('employees', 'noEmployee', amount);
        else add('employees', employeeId, employee ? `${employee.firstName} ${employee.lastName}` : `Dipendente #${employeeId}`,
          {id, month, amount}, cents(expense.payrollNetAmount ?? 0), cents(expense.payrollExtraCompensation ?? 0));
      } else if (expenseType === 'VAT_SETTLEMENT' || supplier?.systemRole === 'VAT_SETTLEMENT') {
        omit('suppliers', 'vatPayments', amount);
      } else if (expenseType === 'TAX_CONTRIBUTION') {
        omit('suppliers', 'taxesAndContributions', amount);
      } else if (supplier?.systemRole === 'COUNTER_MERCHANT' || (!supplier && expenseType === 'COUNTER')) {
        omit('suppliers', 'genericCounter', amount);
      } else if (!supplier) {
        omit('suppliers', 'noSupplier', amount);
      } else {
        add('suppliers', supplier.id, supplier.businessName, {id, month, amount});
      }
    }
    for (const income of source.incomes) {
      const {customer, id, billingMonth, billingYear} = income;
      const amount = cents(source.mode === 'fiscal' ? incomeFiscalAmount(income) : income.amount);
      if (income.incomeType === 'CASH_REGISTER' || customer?.systemRole === 'CASH_REGISTER') {
        omit('customers', 'receipts', amount);
      } else if (!customer || customer.systemRole === 'DEFAULT') {
        omit('customers', 'noCustomer', amount);
      } else {
        // An uncredited income can be included by due date alone. Count it once.
        const billed = source.periods.some(p => p.year === billingYear && p.month === billingMonth);
        const month = billed ? billingMonth : new Date(income.dueDate).getUTCMonth() + 1;
        add('customers', customer.id, customer.businessName, {id, month, amount});
      }
    }
  }
  collect(report, false);
  collect(previous, true);
  function group(kind: ImpactKind): ImpactGroup {
    const rows = [...groups[kind].values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'it') || a.id - b.id);
    // Homonyms keep separate totals and must also be distinguishable in the filter.
    const labels = new Map<string, number>();
    const key = (row: ImpactRow) => row.name.trim().toLowerCase();
    for (const row of rows) labels.set(key(row), (labels.get(key(row)) ?? 0) + 1);
    for (const row of rows) {
      if (labels.get(key(row)) !== 1) row.name += ' #' + row.id;
    }
    return {
      kind, rows, total: rows.reduce((sum, row) => sum + row.total, 0),
      base: cents(kind === 'customers' ? report.totals.totalRevenue : report.totals.totalExpenses),
      excluded: Array.from(excluded[kind], ([label, amount]) => ({label, amount})),
    };
  }
  return [group('suppliers'), ...(showEmployees ? [group('employees')] : []), group('customers')];
}
