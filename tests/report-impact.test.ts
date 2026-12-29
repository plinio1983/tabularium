import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPeriodReport} from '../lib/reports';
import {buildReportImpact, impactComparisonPeriods} from '../lib/report-impact';

const jan = {year: 2026, month: 1};
const periods = [jan, {...jan, month: 2}];
const supplier = {id: 1, businessName: 'Alfa'};
const expense = {id: 1, ...jan, expenseType: 'STANDARD', isDeclared: true, supplier, amount: 10.11, vatRate: 0, payments: []};
const payroll = {...expense, id: 2, supplier: null, expenseType: 'PAYROLL', employeeId: 7,
  employee: {firstName: 'Anna', lastName: 'Verdi'}, amount: 120, payrollNetAmount: 100, payrollExtraCompensation: 20};
const income = {id: 1, billingYear: 2026, billingMonth: 1, amount: 80, customer: supplier, isFiscal: true, vatRate: 0, credits: []};

test('confronto parziale su trimestri a cavallo di anno, anni e mesi personalizzati', () => {
  const compared = {year: 2024, month: 6};
  assert.deepEqual(impactComparisonPeriods(periods, 'quarter', compared), [{year: 2025, month: 10}, {year: 2025, month: 11}]);
  assert.deepEqual(impactComparisonPeriods(periods, 'year', compared), [{year: 2025, month: 1}, {year: 2025, month: 2}]);
  assert.deepEqual(impactComparisonPeriods([jan], 'month', compared), [compared]);
});

for (const mode of ['overall', 'fiscal'] as const) {
  test('incidenza per ID e riconciliazione con il report ' + mode, () => {
    const report = buildPeriodReport(periods, [
      income, {...income, id: 2, incomeType: 'CASH_REGISTER', receiptFiscalAmount: 30},
      {...income, id: 3, customer: {...supplier, systemRole: 'DEFAULT'}},
      {...income, id: 4, customer: null, isFiscal: false},
    ], [
      expense, payroll, {...expense, id: 3, month: 2, amount: 0.12},
      {...expense, id: 4, supplier: {...supplier, id: 2}, amount: 30},
      {...expense, id: 5, supplier: {...supplier, systemRole: 'COUNTER_MERCHANT'}},
      {...expense, id: 6, supplier: null}, {...expense, id: 7, expenseType: 'VAT_SETTLEMENT'},
    ], mode);
    const previous = buildPeriodReport(periods, [income], [expense, {...payroll, employee: undefined}], mode);
    const [suppliers, employees, customers] = buildReportImpact(report, previous, true);
    assert.deepEqual(suppliers.rows.map(r => [r.id, r.total, r.previous]), [[2, 3000, 0], [1, 1023, 1011]]);
    assert.deepEqual(suppliers.rows.map(row => row.name), ['Alfa #2', 'Alfa #1']);
    assert.equal(customers.rows[0].name, 'Alfa');
    assert.equal(suppliers.rows[1].movements.length, 2);
    assert.equal(employees.rows[0].name, 'Anna Verdi');
    assert.equal(employees.rows[0].previous, 12000);
    assert.equal(employees.rows[0].net + employees.rows[0].extra, employees.total);
    assert.equal(suppliers.total + employees.total + suppliers.excluded.reduce((s, item) => s + item.amount, 0), suppliers.base);
    assert.equal(customers.total, 8000);
    assert.equal(customers.excluded[0].amount, mode === 'fiscal' ? 3000 : 8000);
    assert.equal(customers.total + customers.excluded.reduce((s, item) => s + item.amount, 0), customers.base);
    const restricted = buildReportImpact(report, previous, false);
    assert.deepEqual(restricted.map(group => group.kind), ['suppliers', 'customers']);
    assert.ok(!JSON.stringify(restricted).includes('Anna Verdi'));
  });
}

test('incassi non accreditati per scadenza, senza duplicare i movimenti', () => {
  const dueDate = new Date('2026-02-01');
  const report = buildPeriodReport(periods, [{...income, dueDate}, {...income, id: 2, billingYear: 2025, dueDate}], [], 'overall');
  const empty = buildPeriodReport(periods, [], [], 'overall');
  const customers = buildReportImpact(report, empty, true)[2];
  assert.deepEqual(customers.rows[0].movements.map(m => m.month), [1, 2]);
  assert.equal(customers.total, 16000);
  assert.equal(buildReportImpact(empty, report, true).every(group => !group.rows.length && !group.base), true);
});
