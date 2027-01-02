import test from 'node:test';
import assert from 'node:assert/strict';
import {expensePeriodHref, expensePeriodForMode} from '../lib/expense-period-selector';
import {accountingMonthRange, quickPeriodTarget} from '../lib/period-selector';
import {resolveExpenseSearch, getQuickBillingPeriodRange} from '../lib/expenses-search';

const now = new Date('2026-12-10T12:00:00Z');
function params(href: string) {return Object.fromEntries(new URL(href, 'http://localhost').searchParams);}

test('Anno segue la selezione storica per data ordine e periodo contabile', () => {
  const target = quickPeriodTarget('year_to_date', now, '2025');
  assert.equal(target.year, '2025');
  for (const accounting of [false, true]) {
    const filters = params(expensePeriodHref('?supplierId=5', target.value, target.year, accounting));
    const search = resolveExpenseSearch(filters, 'Europe/Rome', now);
    assert.equal(search.supplierIdFilter, 5);
    assert.equal(accounting ? search.quickBillingPeriodFilter : search.dateQuickSelectorValue, target.value);
    assert.deepEqual(accounting ? [search.billingPeriodFromFilter, search.billingPeriodToFilter]
      : [search.orderDateFromFilter, search.orderDateToFilter],
      accounting ? ['2025-01', '2025-12'] : ['2025-01-01', '2025-12-31']);
  }
  assert.deepEqual(quickPeriodTarget('previous_quarter', new Date(2027, 0, 2), '2025'), {value: 'quarter_4', year: '2025'});
});

test('il ritorno ad Anno dopo un intervallo mobile conserva il 2025', () => {
  for (const quick of ['last_30_days', 'last_90_days', 'this_month', 'last_3_months']) {
    const accounting = quick === 'this_month' || quick === 'last_3_months';
    const target = quickPeriodTarget(quick, now, '2025');
    const filters = params(expensePeriodHref('', target.value, target.year, accounting));
    const search = resolveExpenseSearch(filters, 'Europe/Rome', now);
    assert.equal(accounting ? search.billingPeriodToFilter : search.orderDateToFilter,
      accounting ? '2026-12' : '2026-12-10');
    const year = accounting ? filters.billingPeriodYear : filters.dateYear;
    assert.equal(quickPeriodTarget('year_to_date', now, year).year, '2025');
  }
});

test('switch al contabile mantiene gli altri filtri ed elimina i vincoli sulla data ordine', () => {
  const href = expensePeriodHref('?dateQuick=last_90_days&orderDateFrom=2026-09-01&category=MERCE&page=2&saved=updated', 'last_3_months', '2026', true);
  const filters = params(href);
  assert.equal(filters.category, 'MERCE');
  for (const key of ['dateQuick', 'orderDateFrom', 'page', 'saved']) assert.equal(filters[key], undefined);
  const search = resolveExpenseSearch(filters, 'Europe/Rome', now);
  assert.equal(search.useFiscalPeriodFilter, true);
  assert.equal(search.billingPeriodFromFilter, '2026-10');
  assert.equal(search.billingPeriodToFilter, '2026-12');
  assert.equal(search.orderDateFromFilter, '');
});

test('switch alla data ordine rimuove i vincoli contabili e torna alla finestra in giorni', () => {
  const filters = params(expensePeriodHref('?view=fiscale&billingPeriodFrom=2026-01&billingPeriodTo=2026-12&billingPeriodQuick=year_to_date&residual=open', 'last_90_days', '2026', false));
  assert.equal(filters.billingPeriodFrom, undefined);
  assert.equal(filters.billingPeriodQuick, undefined);
  assert.equal(filters.residual, 'open');
  const search = resolveExpenseSearch(filters, 'Europe/Rome', now);
  assert.equal(search.useFiscalPeriodFilter, false);
  assert.equal(search.billingPeriodFromFilter, '');
  assert.equal(search.orderDateToFilter, '2026-12-10');
});

test('periodo contabile usa mesi interi anche a fine mese e a cavallo di anno', () => {
  assert.deepEqual(accountingMonthRange('this_month', new Date(2026, 11, 31)), {from: '2026-12', to: '2026-12'});
  assert.deepEqual(accountingMonthRange('last_3_months', new Date(2026, 0, 1)), {from: '2025-11', to: '2026-01'});
  assert.deepEqual(getQuickBillingPeriodRange('last_90_days', '2026', new Date(2026, 11, 1)), {from: '2026-10', to: '2026-12'});
});

test('scorciatoie equivalenti nelle due modalità e default data ordine', () => {
  assert.equal(expensePeriodForMode('last_30_days', true), 'this_month');
  assert.equal(expensePeriodForMode('last_90_days', true), 'last_3_months');
  assert.equal(expensePeriodForMode('last_3_months', false), 'last_90_days');
  assert.equal(expensePeriodForMode('quarter_3', true), 'quarter_3');
  assert.equal(resolveExpenseSearch({}, 'Europe/Rome', now).useFiscalPeriodFilter, false);
});
