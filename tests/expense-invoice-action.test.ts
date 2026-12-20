import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {canMarkExpenseInvoiceReceived} from '../lib/expense-invoice-action';

import * as invoices from '../lib/expense-invoice';

const source = ts.transpileModule(readFileSync(new URL('../app/api/expenses/bulk/route.ts', import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
}).outputText;
const valid = {id: 1, expenseType: 'STANDARD', isDeclared: true, invoiceStatus: 'IN_ATTESA'};
async function invoke(records: typeof valid[], ids = ['1'], accounting?: Record<string, string>) {
  const writes: unknown[] = [];
  const exports: any = {};
  const mocks: Record<string, unknown> = {
    '@/lib/expense-invoice': invoices,
    '@/lib/expense-invoice-action': {canMarkExpenseInvoiceReceived},
    '@/lib/auth': {workspaceOperationalRoles: [], getWorkspaceApiAccess: async () => ({ok: true, current: {workspace: {id: 2}, company: {id: 3}, user: {id: 4}}})},
    '@/lib/prisma': {prisma: {expense: {
      findMany: async ({where}: any) => {assert.equal(where.workspaceId, 2); assert.equal(where.companyId, 3); return records.map(row => ({...row, amount: 100, vatRate: 22}));},
      update: (args: unknown) => {writes.push(args); return Promise.resolve();},
    }, $transaction: (values: Promise<unknown>[]) => Promise.all(values)}},
    '@/lib/audit': {writeAuditLog: async () => {writes.push('audit');}},
    '@/lib/redirect': {pathFromUrl: () => '/expenses', redirectToPath: (path: string) => path},
    '@/lib/flash': {appendFlash: (path: string, values: Record<string, string>) => `${path}?${new URLSearchParams(values)}`},
  };
  runInNewContext(source, {exports, require: (name: string) => mocks[name] ?? {}, URL});
  const data = new FormData();
  data.set('bulkAction', accounting ? 'change_accounting' : 'invoice_emitted');
  for (const [key, value] of Object.entries(accounting ?? {})) data.set(key, value);
  ids.forEach(id => data.append('ids', id));
  const result = await exports.POST({url: 'http://localhost/api/expenses/bulk', formData: async () => data});
  return {result, writes};
}

test('fattura non prevista, spesa non fiscale, tipologia esclusa e selezioni miste non scrivono nulla', async () => {
  for (const invalid of [
    {...valid, invoiceStatus: 'NON_PREVISTA'}, {...valid, isDeclared: false},
    {...valid, expenseType: 'PAYROLL'}, {...valid, expenseType: 'VAT_SETTLEMENT'},
    {...valid, expenseType: 'TAX_CONTRIBUTION'},
  ]) {
    const single = await invoke([invalid]);
    assert.match(single.result, /error=invalid_bulk_invoice/);
    assert.equal(single.writes.length, 0);
    const mixed = await invoke([valid, {...invalid, id: 2}], ['1', '2']);
    assert.match(mixed.result, /error=invalid_bulk_invoice/);
    assert.equal(mixed.writes.length, 0);
  }
  const missing = await invoke([valid], ['1', '2']);
  assert.equal(missing.writes.length, 0);
  assert.match(missing.result, /error=invalid_bulk_invoice/);
});

test('spese idonee aggiornano lo stato a Ricevuta con esito esplicito', async () => {
  const {result, writes} = await invoke([valid]);
  assert.match(result, /saved=bulk_invoice_received/);
  assert.equal(writes.length, 2);
  assert.equal((writes[0] as any).data.invoiceStatus, 'RICEVUTA');
});

test('la selezione mista confermata invia solo gli ID idonei, senza duplicati', async () => {
  const {eligibleInvoiceSelection} = await import('../lib/expense-invoice-action');
  const selected = eligibleInvoiceSelection(['1', '2', '1', '3'], ['1', '3']);
  assert.deepEqual(selected, {ids: ['1', '3'], excluded: 1});
  const result = await invoke([valid, {...valid, id: 3}], selected.ids);
  assert.match(result.result, /saved=bulk_invoice_received/);
  assert.deepEqual(result.writes.filter(item => item !== 'audit').map((item: any) => item.where.id), [1, 3]);
  assert.deepEqual(eligibleInvoiceSelection(['2'], ['1']), {ids: [], excluded: 1});
});

test('parziale: importo obbligatorio per singola spesa, mai assegnabile a più spese', async () => {
  const fields = {updateInvoiceStatus: 'true', invoiceStatus: 'PARZIALE', invoicedAmount: '60.05'};
  const multiple = await invoke([valid, {...valid, id: 2}], ['1','2'], fields);
  assert.match(multiple.result, /invalid_bulk_accounting/);
  assert.equal(multiple.writes.length, 0);
  for (const invoicedAmount of ['', '0', '-1', '100', '100.01', '0.001', 'abc']) {
    const invalid = await invoke([valid], ['1'], {...fields, invoicedAmount});
    assert.equal(invalid.writes.length, 0);
  }
  const single = await invoke([valid], ['1'], fields);
  assert.equal((single.writes[0] as any).data.invoicedAmount, 60.05);
  const partial = {...valid, invoiceStatus: 'PARZIALE'};
  const unchanged = await invoke([partial], ['1'], {updateVatRate: 'true', vatRate: '10'});
  assert.equal('invoicedAmount' in (unchanged.writes[0] as any).data, false);
  const completed = await invoke([partial]);
  assert.equal((completed.writes[0] as any).data.invoicedAmount, null);
});
