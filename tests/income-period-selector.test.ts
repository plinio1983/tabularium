import test from 'node:test';
import assert from 'node:assert/strict';
import {incomePeriodHref, expensePeriodForMode} from '../lib/expense-period-selector';
import {resolveIncomeSearch, getQuickBillingPeriodRange} from '../lib/incomes-search';

const now = new Date('2026-12-10T12:00:00Z');
const filtersFor = (href: string) => Object.fromEntries(new URL(href, 'http://localhost').searchParams);

test('incassi: switch al contabile mantiene i filtri e rimuove i vincoli sulla data', () => {
  const href = incomePeriodHref('?dateQuick=last_90_days&creditDateFrom=2026-09-01&salesChannel=Online&page=2&saved=updated', expensePeriodForMode('last_90_days', true), '2026', true);
  assert.equal(new URL(href, 'http://localhost').pathname, '/incomes');
  const filters = filtersFor(href);
  assert.equal(filters.salesChannel, 'Online');
  for (const key of ['dateQuick', 'creditDateFrom', 'page', 'saved']) assert.equal(filters[key], undefined);
  const search = resolveIncomeSearch(filters, 'Europe/Rome', now, [], []);
  assert.equal(search.useFiscalPeriodFilter, true);
  assert.equal(search.billingPeriodFromFilter, '2026-10');
  assert.equal(search.billingPeriodToFilter, '2026-12');
  assert.equal(search.creditDateFromFilter, '');
});

test('incassi: switch alla data ordine rimuove i vincoli contabili', () => {
  const filters = filtersFor(incomePeriodHref('?view=fiscale&billingPeriod=2026-01&billingPeriodQuick=year_to_date&salesChannel=Online', 'last_90_days', '2026', false));
  assert.equal(filters.billingPeriod, undefined);
  assert.equal(filters.billingPeriodQuick, undefined);
  assert.equal(filters.salesChannel, 'Online');
  const search = resolveIncomeSearch(filters, 'Europe/Rome', now, [], []);
  assert.equal(search.useFiscalPeriodFilter, false);
  assert.equal(search.billingPeriodFromFilter, '');
  assert.equal(search.creditDateToFilter, '2026-12-10');
});

test('incassi: scorciatoie contabili comprendono mesi interi anche a cavallo di anno', () => {
  assert.deepEqual(getQuickBillingPeriodRange('this_month', '2026', new Date(2026, 11, 10)), {from: '2026-12', to: '2026-12'});
  assert.deepEqual(getQuickBillingPeriodRange('last_3_months', '2026', new Date(2026, 0, 10)), {from: '2025-11', to: '2026-01'});
  assert.deepEqual(getQuickBillingPeriodRange('last_90_days', '2026', new Date(2026, 11, 1)), {from: '2026-10', to: '2026-12'});
});
