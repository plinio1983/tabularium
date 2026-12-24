import test from 'node:test';
import assert from 'node:assert/strict';
import {quickPeriodYears} from '../lib/period-selector';

test('la ricerca rapida mantiene l’anno corrente anche senza movimenti', () => {
  assert.deepEqual(quickPeriodYears([], 2026, () => null), ['2026']);
});

test('gli anni disponibili seguono il campo selezionato, senza duplicati, anni futuri o limite di otto anni', () => {
  const rows = [
    {orderDate: new Date('2011-12-31T00:00:00Z'), billingYear: 2012},
    {orderDate: new Date('2011-06-30T00:00:00Z'), billingYear: 2011},
    {orderDate: null, billingYear: 2020},
    {orderDate: new Date('2027-01-01T00:00:00Z'), billingYear: 2027}
  ];
  assert.deepEqual(quickPeriodYears(rows, 2026, row => row.orderDate?.getUTCFullYear()), ['2026', '2011']);
  assert.deepEqual(new Set(quickPeriodYears(rows, 2026, row => row.billingYear)), new Set(['2026', '2012', '2011', '2020']));
});
