import test from 'node:test';
import assert from 'node:assert/strict';
import {receiptLineSummary, reduceReceiptLines, existingReceiptLines, incomeFiscalAmount, incomeVatAmount} from '../lib/cash-register-lines';
import {exportReceiptCsv, parseReceiptCsv} from '../lib/receipt-csv';

test('multiple receipt lines sum in cents and compute tax separately per rate', () => {
  const lines = [{amount: 12.20, isFiscal: true, vatRate: 22}, {amount: 11, isFiscal: true, vatRate: 10}, {amount: 5, isFiscal: false, vatRate: 0}];
  const summary = receiptLineSummary(lines);
  assert.equal(summary.amount, 28.2);
  assert.equal(summary.receiptFiscalAmount, 23.2);
  assert.equal(summary.receiptVatAmount, 3.2);
  assert.equal(summary.net, 25);
  assert.equal(summary.hasNonFiscal, true);
  assert.equal(summary.mixed, true);
  const stored = {...summary, incomeType: 'CASH_REGISTER'};
  assert.equal(incomeFiscalAmount(stored), 23.2);
  assert.equal(incomeVatAmount(stored), 3.2);
  assert.equal(receiptLineSummary([{amount: 0.10, isFiscal: true, vatRate: 22}, {amount: 0.20, isFiscal: true, vatRate: 22}]).amount, 0.3);
});

test('zero VAT fiscal amounts differ from non-fiscal; old receipts retain their original values', () => {
  assert.equal(receiptLineSummary([{amount: 10, isFiscal: true, vatRate: 0}]).receiptFiscalAmount, 10);
  assert.equal(receiptLineSummary([{amount: 10, isFiscal: false, vatRate: 0}]).receiptFiscalAmount, 0);
  const old = {amount: '12.20', isFiscal: true, vatRate: '22'};
  assert.equal(existingReceiptLines(old).length, 1);
  assert.equal(Math.round(incomeVatAmount(old) * 100), 220);
  assert.equal(incomeFiscalAmount(old), 12.2);
  assert.equal(incomeFiscalAmount({...old, incomeType: 'STANDARD', receiptFiscalAmount: '1'}), 12.2);
});

test('invalid, overflowing and non-fiscal taxable lines are rejected', () => {
  for (const lines of [[], [{amount: 0, isFiscal: true, vatRate: 22}], [{amount: 1.001, isFiscal: true, vatRate: 22}], [{amount: 10, isFiscal: false, vatRate: 22}], [{amount: Infinity, isFiscal: true, vatRate: 22}], [{amount: 10, isFiscal: true, vatRate: 8}]]) assert.throws(() => receiptLineSummary(lines));
});

test('receipt CSV v2 round trips all lines and category and validates its total', () => {
  const lines = [{amount: 12.2, isFiscal: true, vatRate: 22}, {amount: 5, isFiscal: false, vatRate: 0}];
  const row = {origin: 'receipt-1', date: '2026-10-14T12:00:00Z', description: 'Vendita', amount: '17.20', fiscal: true, vat: '22', channelCode: 'GOODS', channel: 'Negozio', method: 'Cash', bank: 'Cassa', period: '2026-10', notes: '', lines, category: 'Vendite'};
  const csv = exportReceiptCsv([row]);
  const parsed = parseReceiptCsv(csv)[0];
  assert.equal(parsed.error, undefined);
  assert.deepEqual(parsed.row, {...row, date: new Date(row.date).toISOString()});
  assert.ok(parseReceiptCsv(exportReceiptCsv([{...row, amount: '18.20'}]))[0].error);
});

test('SUB ripartisce euro e percentuali per riga conservando aliquote, descrizioni e fiscalità', () => {
  const lines = [
    {amount: 50, vatRate: 22, isFiscal: true, description: 'Primo'},
    {amount: 30, vatRate: 10, isFiscal: true},
    {amount: 20, vatRate: 0, isFiscal: false}
  ];
  const expected = lines.map((line, i) => ({...line, amount: [45, 27, 18][i]}));
  for (const percent of [false, true]) {
    const {lines: reduced} = reduceReceiptLines(lines, 1000, percent);
    assert.deepEqual(reduced, expected);
    const summary = receiptLineSummary(reduced!);
    assert.equal(summary.amount, 90);
    assert.equal(summary.receiptFiscalAmount, 72);
    assert.equal(summary.receiptVatAmount, 10.56); // 8,11 + 2,45 dopo arrotondamento per riga.
    assert.ok(summary.hasNonFiscal);
  }
  assert.equal(receiptLineSummary(lines).amount, 100);
});

test('SUB assegna i centesimi ai resti maggiori e risolve le parità in ordine di inserimento', () => {
  const line = (amount: number) => ({amount, isFiscal: true, vatRate: 4});
  const lines = [line(1), line(1), line(2)];
  assert.deepEqual(reduceReceiptLines(lines, 1, false).lines, [line(1), line(1), line(1.99)]);
  assert.deepEqual(reduceReceiptLines(lines, 3, false).lines, [line(.99), line(.99), line(1.99)]);
  assert.deepEqual(reduceReceiptLines([line(.05)], 1000, true).lines, [line(.04)]);
  const large = reduceReceiptLines([line(500000000), line(499999999.99)], 50000000000, false);
  assert.equal(receiptLineSummary(large.lines!).amount, 499999999.99);
});

test('SUB blocca valori non validi, riduzioni nulle e righe azzerate', () => {
  const lines = [{amount: .01, isFiscal: true, vatRate: 22}, {amount: .99, isFiscal: true, vatRate: 4}];
  for (const value of [-1, 0, 100, 101]) assert.ok(reduceReceiptLines(lines, value, false).error);
  for (const value of [1, 9000, 9999, 10000, 10100]) assert.ok(reduceReceiptLines(lines, value, true).error);
});
