import test from 'node:test';
import assert from 'node:assert/strict';
import {summaryListHref, entityFilterId, linkedRecordListHref, linkedListReturnHref, resetRecordListHref, linkedListContextEntries} from '../lib/linked-record-list';
import {resolveExpenseSearch, matchesExpenseSearch} from '../lib/expenses-search';
import {resolveIncomeSearch, matchesIncomeSearch} from '../lib/incomes-search';
import {expensePeriodHref, incomePeriodHref} from '../lib/expense-period-selector';
import {liveSearchParams} from '../lib/live-search';
const now = new Date('2026-12-15T12:00:00Z');
const origin = '/suppliers/7?returnTo=%2Fsuppliers%3FsupplierQuick%3DAlfa';

test('entity links open all periods using an exact ID and preserve the original detail return path', () => {
  for (const [kind, path, detail] of [['supplier', '/expenses', origin], ['employee', '/expenses', '/employees/7'], ['customer', '/incomes', '/clients/7']] as const) {
    const url = new URL(linkedRecordListHref(kind, 7, detail), 'http://local');
    assert.equal(url.pathname, path);
    assert.equal(url.searchParams.get(`${kind}Id`), '7');
    assert.equal(url.searchParams.get('mobileList'), '1');
    assert.equal(url.searchParams.get('dateQuick'), 'all');
    assert.equal(url.searchParams.get('view'), 'andamento');
    assert.equal(linkedListReturnHref(url.searchParams.get('listReturnTo'), path), detail);
  }
});
test('closing rejects external and unrelated return targets and strips the old embedded-list flag', () => {
  for (const value of ['https://evil.test/suppliers/7', '//evil.test/suppliers/7', '/expenses?mobileList=1', '/clients/7', '/suppliers/not-a-number']) assert.equal(linkedListReturnHref(value, '/expenses'), '');
  assert.equal(linkedListReturnHref('/suppliers/7?mobileList=1&new=1&returnTo=%2Fsuppliers', '/expenses'), '/suppliers/7?returnTo=%2Fsuppliers');
});
test('reset, quick periods and search preserve entity context while removing additional filters', () => {
  const filters = {supplierId: '7', listReturnTo: origin, paymentStatus: 'IN_ATTESA', supplierQuick: 'text', dateQuick: 'last_30_days'};
  const reset = new URL(resetRecordListHref('/expenses', filters, true), 'http://local');
  assert.equal(reset.searchParams.get('supplierId'), '7');
  assert.equal(reset.searchParams.get('listReturnTo'), origin);
  assert.equal(reset.searchParams.get('dateQuick'), 'all');
  assert.equal(reset.searchParams.has('paymentStatus'), false);
  assert.equal(reset.searchParams.has('supplierQuick'), false);
  assert.equal(resetRecordListHref('/expenses', {}, true), '/expenses?mobileList=1');
  for (const href of [expensePeriodHref(reset.search, 'last_30_days', '2026', false), incomePeriodHref(reset.search, 'all', '2026', false)]) {
    const params = new URL(href, 'http://local').searchParams;
    assert.equal(params.get('listReturnTo'), origin);
    assert.equal(params.get('supplierId'), '7');
  }
  assert.equal(liveSearchParams(reset.search, 'supplierQuick', 'New').get('listReturnTo'), origin);
  assert.deepEqual(linkedListContextEntries(filters), [['supplierId', '7'], ['listReturnTo', origin]]);
});
const expense: any = {id: 1, supplierId: 7, employeeId: 8, expenseType: 'STANDARD', receivedDate: new Date('2020-01-01'), year: 2020, month: 1, amount: 100, vatRate: 22, isDeclared: true, affectsFiscalProfit: true, category: null, supplier: {businessName: 'Alfa'}, employee: null, merchant: null, description: 'Alfa', payments: [], attachments: [], dueDate: null, paymentStatus: 'IN_ATTESA'};
const income: any = {id: 1, customerId: 9, incomeType: 'STANDARD', orderDate: new Date('2020-01-01'), creditDate: new Date('2020-01-01'), billingYear: 2020, billingMonth: 1, amount: 100, vatRate: 22, isFiscal: true, salesChannelRef: {name: 'Banco'}, customer: {businessName: 'Alfa'}, description: 'Alfa', credits: [], attachments: []};
test('shared list/export filters match exact entity IDs and include historical records', () => {
  for (const [field, matching] of [['supplierId', 7], ['employeeId', 8]] as const) {
    const search = resolveExpenseSearch({dateQuick: 'all', [field]: String(matching)}, 'Europe/Rome', now);
    assert.equal(matchesExpenseSearch(expense, search), true);
    assert.equal(matchesExpenseSearch({...expense, [field]: 99}, search), false);
    assert.equal(matchesExpenseSearch(expense, resolveExpenseSearch({dateQuick: 'all', [field]: 'invalid'}, 'Europe/Rome', now)), false);
  }
  const search = resolveIncomeSearch({dateQuick: 'all', customerId: '9'}, 'Europe/Rome', now, [], []);
  assert.equal(matchesIncomeSearch(income, search), true);
  assert.equal(matchesIncomeSearch({...income, customerId: 99}, search), false);
  assert.equal(entityFilterId('invalid'), 0);
  assert.equal(entityFilterId(undefined), null);
});

test('supplier summary filters include both received statuses and retain the supplier on reset', () => {
  const base = linkedRecordListHref('supplier', 7, origin);
  const filters = (invoiceStatus: 'received' | 'not_received') =>
    Object.fromEntries(new URL(summaryListHref(base, {invoiceStatus}), 'http://local').searchParams);
  const records = ['RICEVUTA', 'INVIATA_SDI', 'PARZIALE', 'IN_ATTESA', 'NON_PREVISTA']
    .map(invoiceStatus => ({...expense, invoiceStatus}));
  records.push({...records[0], supplierId: 99}, {...records[0], isDeclared: false});
  for (const status of ['received', 'not_received'] as const) {
    const search = resolveExpenseSearch(filters(status), 'Europe/Rome', now);
    assert.deepEqual(records.filter(row => matchesExpenseSearch(row, search)).map(row => row.invoiceStatus),
      status === 'received' ? ['RICEVUTA', 'INVIATA_SDI'] : ['PARZIALE', 'IN_ATTESA']);
    assert.equal(filters(status).listReturnTo, origin);
    assert.equal(filters(status).mobileList, '1');
    const reset = new URL(resetRecordListHref('/expenses', filters(status), true), 'http://local');
    assert.equal(reset.searchParams.has('invoiceStatus'), false);
    assert.equal(reset.searchParams.get('supplierId'), '7');
    assert.equal(reset.searchParams.get('listReturnTo'), origin);
  }
});

test('employee payments and open balances both include a partially paid salary', () => {
  const base = linkedRecordListHref('employee', 8, '/employees/8');
  const records = [0, 40, 100].map(amount => ({...expense, expenseType: 'PAYROLL', payments: amount ? [{amount}] : []}));
  const search = (href: string) => resolveExpenseSearch(Object.fromEntries(new URL(href, 'http://local').searchParams), 'Europe/Rome', now);
  const paid = search(summaryListHref(base, {paymentStatus: 'with_payments'}));
  const open = search(summaryListHref(base, {residual: 'open'}));
  assert.deepEqual(records.map(row => matchesExpenseSearch(row, paid)), [false, true, true]);
  assert.deepEqual(records.map(row => matchesExpenseSearch(row, open)), [true, true, false]);
});

test('annual links use accounting year independently of dates and fiscal status', () => {
  const annual = (base: string) => Object.fromEntries(new URL(summaryListHref(base, {accountingYear: 2026}), 'http://local').searchParams);
  const expenses = resolveExpenseSearch(annual(linkedRecordListHref('supplier', 7, origin)), 'Europe/Rome', now);
  assert.equal(matchesExpenseSearch({...expense, year: 2026, isDeclared: false}, expenses), true);
  assert.equal(matchesExpenseSearch(expense, expenses), false);
  const base = linkedRecordListHref('customer', 9, '/clients/9');
  const incomes = resolveIncomeSearch(annual(base), 'Europe/Rome', now, [], []);
  assert.equal(matchesIncomeSearch({...income, billingYear: 2026, isFiscal: false}, incomes), true);
  assert.equal(matchesIncomeSearch(income, incomes), false);
  const open = resolveIncomeSearch(Object.fromEntries(new URL(summaryListHref(base, {creditStatus: 'not_complete'}), 'http://local').searchParams), 'Europe/Rome', now, [], []);
  assert.equal(matchesIncomeSearch({...income, credits: [{amount: 50}]}, open), true);
  assert.equal(matchesIncomeSearch({...income, credits: [{amount: 100}]}, open), false);
});
