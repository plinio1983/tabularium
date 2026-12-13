import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeIncomeReceipts} from '../lib/income-receipt-summary';
import {incomePeriodHref} from '../lib/expense-period-selector';

const receipt = (amount: number, when: string) => ({incomeType: 'CASH_REGISTER', amount, creditDate: new Date(when)});

test('receipt summary counts individual receipts, includes nonfiscal amounts and groups by company day', () => {
  const records = [receipt(10, '2026-10-14T22:30:00Z'), receipt(20, '2026-10-15T10:00:00Z'), receipt(25, '2026-10-14T10:00:00Z'),
    {...receipt(1000, '2026-10-14T10:00:00Z'), incomeType: 'STANDARD'}];
  assert.deepEqual(summarizeIncomeReceipts(records, 'Europe/Rome'), {count: 3, average: 55 / 3, bestDay: '2026-10-15'});
});

test('empty receipt summary and equal day totals are deterministic', () => {
  assert.deepEqual(summarizeIncomeReceipts([], 'Europe/Rome'), {count: 0, average: 0, bestDay: null});
  const records = [receipt(.3, '2026-10-15T12:00:00Z'), receipt(.1, '2026-10-14T12:00:00Z'), receipt(.2, '2026-10-14T13:00:00Z')];
  assert.equal(summarizeIncomeReceipts(records, 'Europe/Rome').bestDay, '2026-10-14');
});

test('income period navigation retains receipt mode and the other search filters', () => {
  const params = new URL(incomePeriodHref('incomeType=receipts&customerQuick=banco&fiscal=no', 'this_month', '2026', false), 'http://localhost').searchParams;
  assert.equal(params.get('incomeType'), 'receipts');
  assert.equal(params.get('customerQuick'), 'banco');
  assert.equal(params.get('fiscal'), 'no');
});
