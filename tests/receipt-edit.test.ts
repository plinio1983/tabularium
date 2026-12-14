import test from 'node:test';
import assert from 'node:assert/strict';
import {receiptEditLines, receiptEditPayload, type ReceiptEditData} from '../lib/receipt-edit';
const data: ReceiptEditData = {
  receipt: {id: 42, creditDate: '2026-10-25T09:34:12.000Z', description: 'Banco', salesChannelId: 2, incomeCategoryId: 3, paymentMethodId: 4, bankId: 5,
    lines: [{amount: 12.2, isFiscal: true, vatRate: 22, description: 'Prima'}, {amount: 11, isFiscal: true, vatRate: 10}, {amount: 5, isFiscal: false, vatRate: 0, description: 'Seconda'}]},
  methods: [{id: 4, name: 'Contanti', enabled: true, systemRole: 'CASH', defaultBankId: 5, bankRules: []}, {id: 6, name: 'Carta', enabled: true, defaultBankId: 5, bankRules: []}],
  banks: [{id: 5, name: 'Cassa'}], channels: [{id: 2, name: 'Banco'}],
};
function draft() {return {lines: receiptEditLines(data.receipt.lines), date: '2026-10-25', description: 'Banco', channelId: '2', methodId: '4', bankId: '5'};}
test('receipt edit preserves mixed lines, their descriptions, category and original timestamp', () => {
  const payload = receiptEditPayload(data, draft(), 'Europe/Rome');
  assert.deepEqual(payload.lines, data.receipt.lines.map(line => ({...line, description: line.description ?? null})));
  assert.equal(payload.creditDate, data.receipt.creditDate);
  assert.equal(payload.incomeCategoryId, 3);
});
test('receipt edit changes the day without shifting it across timezone boundaries', () => {
  const payload = receiptEditPayload(data, {...draft(), date: '2026-10-26'}, 'Europe/Rome');
  assert.equal(payload.creditDate, '2026-10-26T11:00:00.000Z');
  assert.throws(() => receiptEditPayload(data, {...draft(), date: '2026-02-31'}, 'Europe/Rome'));
});
test('receipt edit rejects invalid lines, foreign options and noncash nonfiscal payments', () => {
  assert.throws(() => receiptEditPayload(data, {...draft(), methodId: '6'}, 'Europe/Rome'), /contanti/);
  assert.throws(() => receiptEditPayload(data, {...draft(), bankId: '999'}, 'Europe/Rome'), /conto/);
  assert.throws(() => receiptEditPayload(data, {...draft(), channelId: '999'}, 'Europe/Rome'), /canale/);
  const invalid = draft(); invalid.lines[0].amount = '';
  assert.throws(() => receiptEditPayload(data, invalid, 'Europe/Rome'), /Importo/);
});
