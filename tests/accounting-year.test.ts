import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accountingYear, applyPickerYear, reportHref, validAccountingYear, yearDestination} from '../lib/accounting-year';
import {quickPeriodTarget} from '../lib/period-selector';
import {resolveReceiptPeriod} from '../lib/receipt-period';

const today = {year: 2027, month: 1};

test('la preferenza resta per società e utente al cambio di esercizio', () => {
  const membership = {accountingYears: {2: 2026, 3: 2024}};
  const company = {id: 2, timeZone: 'Europe/Rome'};
  const now = new Date('2026-12-31T23:30:00Z');
  assert.equal(accountingYear({membership, company}, now), 2026);
  assert.equal(accountingYear({membership, company: {...company, id: 3}}, now), 2024);
  assert.equal(accountingYear({membership: {accountingYears: {}}, company}, now), 2027);
  assert.equal(accountingYear({membership, company: {...company, id: 4, timeZone: 'UTC'}}, now), 2026);
  for (const year of [2028, 2026.1, 0, '2026', NaN]) assert.equal(validAccountingYear(year, 2027), false);
});

test('la navigazione Report rispetta l’anno a gennaio e limita mesi e trimestri futuri', () => {
  assert.match(reportHref({year: 2026, today}, 'Europe/Rome'), /^\/months\/2026\/12\?/);
  assert.match(reportHref({year: 2027, today}, 'Europe/Rome'), /^\/months\/2027\/1\?/);
  assert.equal(yearDestination('/months/2026/10','mode=vat&period=quarter',2027,today), '/months/2027/1?mode=vat&period=quarter');
  assert.equal(yearDestination('/months/2026/10','mode=fiscal&compare=custom&compareMonth=2025-02',2025,today), '/months/2025/10?mode=fiscal');
  assert.equal(yearDestination('/','overviewMonth=2027-01',2026,today), '/?annualYear=2026');
  assert.equal(yearDestination('/employees/12','returnTo=/employees',2026,today), undefined);
});

test('i filtri ripristinati seguono l’anno mantenendo soggetto e date personalizzate', () => {
  const saved = new URLSearchParams('accountingYear=2024&paymentStatus=with_payments');
  applyPickerYear(saved, 2026);
  assert.equal(saved.toString(), 'accountingYear=2026&paymentStatus=with_payments');
  for (const key of ['date', 'billingPeriod']) {
    const params = new URLSearchParams({[key+'Quick']: 'year_to_date', [key+'Year']: '2024', supplierId:'11'});
    applyPickerYear(params, 2026);
    assert.equal(params.get(key+'Year'), '2026');
    assert.equal(params.get('supplierId'), '11');
  }
  const custom = 'dateFrom=2025-12-15&dateTo=2026-01-15';
  assert.equal(yearDestination('/expenses/payments',custom,2026,today), '/expenses/payments?'+custom);
  const target = quickPeriodTarget('current_quarter',new Date(2027,0,2),'2025');
  assert.equal(target.year,'2025');
  assert.equal(resolveReceiptPeriod({dateQuick:target.value,dateYear:target.year},'2027-01-02').to,'2025-03-31');
  assert.equal(resolveReceiptPeriod({dateQuick:'last_30_days',dateYear:'2025'},'2027-01-02').to,'2027-01-02');
});
