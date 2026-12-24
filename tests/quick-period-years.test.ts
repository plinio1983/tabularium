import test from 'node:test';
import assert from 'node:assert/strict';
import {quickPeriodYears} from '../lib/period-selector';

test('la ricerca rapida mantiene l’anno corrente e il precedente anche senza movimenti', () => {
  assert.deepEqual(quickPeriodYears([], 2026, () => null), ['2026', '2025']);
});

test('al cambio di anno il precedente resta selezionabile una sola volta', () => {
  assert.deepEqual(quickPeriodYears([2026, 2026, 2027, 2023], 2027, year => year), ['2027', '2026', '2023']);
});

test('gli anni disponibili seguono il campo selezionato, senza duplicati, anni futuri o limite di otto anni', () => {
  const rows = [
    {orderDate: new Date('2011-12-31T00:00:00Z'), billingYear: 2012},
    {orderDate: new Date('2011-06-30T00:00:00Z'), billingYear: 2011},
    {orderDate: null, billingYear: 2020},
    {orderDate: new Date('2027-01-01T00:00:00Z'), billingYear: 2027}
  ];
  assert.deepEqual(quickPeriodYears(rows, 2026, row => row.orderDate?.getUTCFullYear()), ['2026', '2025', '2011']);
  assert.deepEqual(new Set(quickPeriodYears(rows, 2026, row => row.billingYear)), new Set(['2026', '2025', '2012', '2011', '2020']));
});
