import {receiptListDate} from '../lib/income-list';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import type {Prisma} from '../generated/prisma/client';
import type {ReceiptChange} from '../lib/receipt-bulk-edit';

// The shared register helpers import Prisma. All database calls below use the transaction double.
process.env.TABULARIUM_ALLOW_BUILD_DATABASE_URL = '1';
const {receiptBulkInput, moveReceiptDate, updateReceipts}: typeof import('../lib/receipt-bulk-edit') =
  createRequire(import.meta.url)('../lib/receipt-bulk-edit.ts');

const company = {id: 10, timeZone: 'Europe/Rome'};
const receipts = [1, 2].map(id => ({id, paymentMethodId: 3, salesChannelId: id, isFiscal: true,
  receiptLines: [] as {id: number}[], creditDate: new Date('2026-01-11T08:12:34.123Z')}));

function fixture(rows = receipts) {
  const writes: any[] = [];
  const credits: any[] = [];
  const tx = {
    income: {
      findMany({where}: any) {
        assert.deepEqual(where, {workspaceId: 20, companyId: 10, incomeType: 'CASH_REGISTER', id: {in: [1, 2]}});
        return rows;
      },
      updateMany(args: any) {writes.push(args); return {count: args.where.id.in.length};}
    },
    incomeCredit: {updateMany(args: any) {credits.push(args);}},
    incomeSalesChannel: {findFirst: () => ({id: 2})},
    paymentMethod: {findMany: () => [
      {id: 3, systemRole: 'CASH', cashRegisterDefaultBankId: 6},
      {id: 4, systemRole: null, cashRegisterDefaultBankId: 7},
      {id: 5, systemRole: null, cashRegisterDefaultBankId: null}
    ]},
    bank: {findMany: () => [{id: 6, isFallback: true}, {id: 7}, {id: 8}]},
    cashRegisterBankRule: {findMany: () => [{paymentMethodId: 4, salesChannelId: 2, bankId: 8}]}
  } as unknown as Prisma.TransactionClient;
  return {writes, credits, apply: (change: ReceiptChange) => updateReceipts(tx, 20, company, {ids: [1, 2], change})};
}

test('receipt bulk validation accepts exactly one change for at least two unique receipts', () => {
  const change = {kind: 'description', description: ' Comune '};
  assert.deepEqual(receiptBulkInput.parse({ids: [1, 1, 2], change}), {ids: [1, 2], change: {...change, description: 'Comune'}});
  assert.equal(receiptBulkInput.safeParse({ids: [1, 1], change}).success, false);
  for (const invalid of [{...change, amount: 10}, {...change, description: ' '}, {...change, description: 'A'.repeat(201)},
    {kind: 'date', date: '2026-02-29'}, {kind: 'payment'}, {kind: 'payment', bankId: -1}, {kind: 'fiscal'}]) {
    assert.equal(receiptBulkInput.safeParse({ids: [1, 2], change: invalid}).success, false);
  }
});

test('common date keeps local times and updates both dates, period and credits', async () => {
  const f = fixture();
  await f.apply({kind: 'date', date: '2027-07-14'});
  const date = new Date('2027-07-14T07:12:34.123Z');
  assert.deepEqual(f.writes[0].data, {creditDate: date, orderDate: date, billingMonth: 7, billingYear: 2027});
  assert.deepEqual(f.credits, [{where: {incomeId: {in: [1, 2]}}, data: {creditDate: date}}]);
  assert.throws(() => moveReceiptDate(new Date('2026-01-01T01:30Z'), '2026-03-29', company.timeZone), /orari/);
  const repeated = new Date('2026-10-25T00:30Z');
  assert.equal(moveReceiptDate(repeated, '2026-10-25', company.timeZone), repeated);
});

test('preserving banks and changing the common description leave credit and line data alone', async () => {
  const f = fixture();
  await f.apply({kind: 'channel', salesChannelId: 2, recalculate: false});
  await f.apply({kind: 'description', description: 'Comune'});
  assert.deepEqual(f.writes.map(w => w.data), [{salesChannelId: 2}, {description: 'Comune'}]);
  assert.deepEqual(f.credits, []);
});

test('method change routes each credit by its channel, explicit account overrides rules', async () => {
  const f = fixture();
  await f.apply({kind: 'payment', paymentMethodId: 4});
  assert.deepEqual(f.writes.map(w => w.data), [{paymentMethodId: 4, creditBankId: 7}, {paymentMethodId: 4, creditBankId: 8}]);
  assert.deepEqual(f.credits.map(w => w.data), [{paymentMethodId: 4, bankId: 7}, {paymentMethodId: 4, bankId: 8}]);
  const override = fixture();
  await override.apply({kind: 'payment', paymentMethodId: 4, bankId: 7});
  assert.deepEqual(override.credits, [{where: {incomeId: {in: [1, 2]}}, data: {paymentMethodId: 4, bankId: 7}}]);
});

test('recalculation uses the new channel without replacing methods, bank-only changes do the same', async () => {
  const f = fixture(receipts.map(row => ({...row, paymentMethodId: 4})));
  await f.apply({kind: 'channel', salesChannelId: 2, recalculate: true});
  await f.apply({kind: 'payment', bankId: 7});
  assert.deepEqual(f.writes.map(w => w.data), [{salesChannelId: 2, creditBankId: 8}, {creditBankId: 7}]);
  assert.deepEqual(f.credits.map(w => w.data), [{bankId: 8}, {bankId: 7}]);
});

test('incomplete selection, mixed lines, missing routing and invalid accounts block all writes', async () => {
  const mixed = fixture([receipts[0], {...receipts[1], receiptLines: [{id: 15}]}]);
  const incomplete = fixture(receipts.slice(0, 1));
  const f = fixture();
  await assert.rejects(mixed.apply({kind: 'payment', paymentMethodId: 4}), /non fiscali: 1/);
  await assert.rejects(incomplete.apply({kind: 'description', description: 'Comune'}), /Selezione/);
  await assert.rejects(f.apply({kind: 'payment', bankId: 7}), /Cassa/);
  await assert.rejects(f.apply({kind: 'payment', paymentMethodId: 5}), /Conto/);
  await assert.rejects(f.apply({kind: 'payment', bankId: 99}), /Conto/);
  for (const result of [mixed, incomplete, f]) assert.deepEqual([...result.writes, ...result.credits], []);
});

test('moving an early receipt to the first of a month keeps its local day in list headings', () => {
  const moved = moveReceiptDate(new Date('2026-01-03T23:15:00.123Z'), '2026-07-01', company.timeZone);
  assert.equal(moved.toISOString(), '2026-06-30T22:15:00.123Z');
  assert.equal(receiptListDate(moved, company.timeZone)?.toISOString(), '2026-07-01T00:15:00.123Z');
  assert.equal(receiptListDate(null, company.timeZone), null);
});

test('mixed totals also block non-cash payment when historical line details are absent', async () => {
  const historical = receipts.map(row => ({...row, amount: '10.00', receiptFiscalAmount: '9.99'}));
  const f = fixture(historical);
  await assert.rejects(f.apply({kind: 'payment', paymentMethodId: 4}), /non fiscali: 2/);
  assert.deepEqual([...f.writes, ...f.credits], []);
});

function taxFixture() {
  const cash = {systemRole: 'CASH'};
  const rows = receipts.map((row, i) => ({...row, amount: 0.06, vatRate: 0, receiptFiscalAmount: i ? 0.03 : 0.06,
    receiptVatAmount: 0, paymentMethodRef: cash, credits: [{paymentMethod: cash}],
    receiptLines: [
      {id: 10 + i, amount: 0.03, isFiscal: true, vatRate: 4},
      {id: 20 + i, amount: 0.03, isFiscal: !i, vatRate: i ? 0 : 10}
    ]}));
  const heads: any[] = [], lines: any[] = [];
  const tx = {
    income: {findMany: () => rows, update(args: any) {heads.push(args);}},
    incomeReceiptLine: {updateMany(args: any) {lines.push(args);}}
  } as unknown as Prisma.TransactionClient;
  return {rows, heads, lines, run: (change: Extract<ReceiptChange, {kind: 'tax'}>) =>
    updateReceipts(tx, 20, company, {ids: [1, 2], change})};
}

test('tax changes require explicit supported rates except when clearing fiscal status', () => {
  const valid = (change: object) => receiptBulkInput.safeParse({ids: [1, 2], change: {kind: 'tax', ...change}}).success;
  assert.ok(valid({mode: 'nonFiscal'}));
  assert.ok(valid({mode: 'vat', vatRate: 0}));
  assert.ok(valid({mode: 'fiscal', vatRate: 22}));
  assert.ok(!valid({mode: 'nonFiscal', vatRate: 4}));
  assert.ok(!valid({mode: 'vat', vatRate: 15}));
  assert.ok(!valid({mode: 'fiscal'}));
});

test('VAT preview rounds each line, leaves non-fiscal lines alone and writes only on confirmation', async () => {
  const f = taxFixture();
  const change = {kind: 'tax', mode: 'vat', vatRate: 22} as const;
  const {preview} = await f.run(change);
  assert.ok(preview);
  assert.deepEqual(preview, {version: preview.version, total: 0.12, lines: 3, changed: 2,
    fiscalBefore: 0.09, fiscalAfter: 0.09, vatBefore: 0, vatAfter: 0.03});
  assert.deepEqual([...f.heads, ...f.lines], []);
  assert.deepEqual(await f.run({...change, version: preview.version}), {updated: 2});
  assert.deepEqual(f.lines, [{where: {incomeId: {in: [1, 2]}, isFiscal: true}, data: {isFiscal: true, vatRate: 22}}]);
  assert.deepEqual(f.heads.map(h => h.data), [
    {isFiscal: true, vatRate: 22, receiptFiscalAmount: 0.06, receiptVatAmount: 0.02},
    {isFiscal: true, vatRate: 22, receiptFiscalAmount: 0.03, receiptVatAmount: 0.01}
  ]);
});

test('fiscal conversion supports 0% and non-fiscal conversion clears tax and invoice status', async () => {
  for (const change of [{kind: 'tax', mode: 'fiscal', vatRate: 0}, {kind: 'tax', mode: 'nonFiscal'}] as const) {
    const f = taxFixture();
    const {preview} = await f.run(change);
    assert.ok(preview);
    await f.run({...change, version: preview.version});
    const isFiscal = change.mode === 'fiscal';
    assert.deepEqual(f.lines[0].data, {isFiscal, vatRate: 0});
    assert.deepEqual(f.heads[1].data, {isFiscal, vatRate: 0, receiptFiscalAmount: isFiscal ? 0.06 : 0,
      receiptVatAmount: 0, invoiceStatus: isFiscal ? 'EMESSA' : null});
  }
});

test('tax changes reject stale previews, non-cash credits and mismatched totals without writes', async () => {
  const f = taxFixture();
  const change = {kind: 'tax', mode: 'nonFiscal'} as const;
  const {preview} = await f.run(change);
  assert.ok(preview);
  f.rows[0].receiptLines[0].vatRate = 22;
  await assert.rejects(f.run({...change, version: preview.version}), /cambiati/);
  f.rows[0].credits[0].paymentMethod = {systemRole: 'CARD'};
  await assert.rejects(f.run(change), /contanti/);
  f.rows[1].amount = 1;
  await assert.rejects(f.run(change), /totali/);
  assert.deepEqual([...f.heads, ...f.lines], []);
});

test('VAT-only changes skip non-fiscal legacy receipts and count only edited receipts', async () => {
  const f = taxFixture();
  Object.assign(f.rows[1], {receiptLines: [], isFiscal: false, receiptFiscalAmount: 0});
  const change = {kind: 'tax', mode: 'vat', vatRate: 10} as const;
  const {preview} = await f.run(change);
  assert.ok(preview);
  assert.equal(preview.changed, 1);
  assert.deepEqual(await f.run({...change, version: preview.version}), {updated: 1});
  assert.deepEqual(f.heads.map(h => h.where.id), [1]);
});
