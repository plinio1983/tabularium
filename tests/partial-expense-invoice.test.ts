import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import ts from 'typescript';
import * as XLSX from 'xlsx';
import {importExpensesWorkbook} from '../lib/expense-import';

const require = createRequire(import.meta.url);
function handler(edit: boolean, invoicedAmount: number | null = null) {
  const writes: Record<string, unknown>[] = [];
  const save = async ({data}: {data: Record<string, unknown>}) => {writes.push(data); return {id: 1};};
  const mocks: Record<string, unknown> = {
    '@/lib/auth': {getWorkspaceApiAccess: async () => ({ok: true, current: {workspace: {id: 2}, company: {id: 3, timeZone: 'Europe/Rome'}, user: {id: 4}}})},
    '@/lib/prisma': {prisma: {expense: {create: save, update: save, findFirst: async () => ({
      id: 1, expenseType: 'STANDARD', invoiceStatus: 'PARZIALE', invoicedAmount, attachments: []
    })}}},
    '@/lib/supplier-reference': {resolveExistingSupplierReference: async () => ({id: 1, businessName: 'Test'})},
    '@/lib/attachments': {saveExpenseAttachmentFiles: async () => []},
    '@/lib/audit': {writeAuditLog: async () => {}},
  };
  const path = edit ? '../app/api/expenses/[id]/route.ts' : '../app/api/expenses/route.ts';
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
  }).outputText;
  const api: any = {};
  runInNewContext(code, {exports: api, URL, Response, Error, require: (id: string) => mocks[id] ?? require(id.replace('@/', '../'))});
  return {writes, async submit(fields: Record<string, string>) {
    const body = new FormData();
    for (const [key, value] of Object.entries({expenseType: 'STANDARD', amount: '100.00', description: 'Test',
      billingPeriod: '2026-09', isDeclared: 'true', invoiceStatus: 'PARZIALE', ...fields})) body.set(key, value);
    return api.POST(new Request('http://localhost/api/expenses', {method: 'POST', body, headers: {Accept: 'application/json'}}),
      {params: Promise.resolve({id: '1'})});
  }};
}

for (const edit of [false, true]) {
  test(`${edit ? 'modifica' : 'creazione'} spesa con fattura parziale`, async () => {
    const {writes, submit} = handler(edit);
    for (const invoicedAmount of ['', '0', '-1', '100', '100.01', '0.001']) {
      assert.equal((await submit({invoicedAmount})).status, 400);
    }
    assert.equal(writes.length, 0);
    await submit({invoicedAmount: '60.05'});
    assert.equal(writes[0].invoicedAmount, 60.05);
    await submit({invoiceStatus: 'RICEVUTA', invoicedAmount: '60.05'});
    assert.equal(writes[1].invoicedAmount, null);
  });
}

test('salvataggio dei soli pagamenti conserva la fatturazione anche per spese storiche', async () => {
  for (const amount of [null, 50.01]) {
    const {writes, submit} = handler(true, amount);
    await submit({});
    assert.equal(writes[0].invoicedAmount, amount);
  }
});

test('importazione: valida la colonna Importo fattura prima di scrivere', async () => {
  const book = XLSX.read(readFileSync('public/templates/import-spese-template.xlsx'), {type: 'buffer'});
  const sheet = book.Sheets.Spese;
  assert.equal(sheet.V1.v, 'Importo fattura');
  sheet.I2.v = 'PARZIALE';
  sheet.V2 = {t: 'n', v: 122};
  const buffer = XLSX.write(book, {type: 'buffer', bookType: 'xlsx'});
  await assert.rejects(importExpensesWorkbook(buffer, {workspaceId: -1, companyId: -1}), /importo fattura/);
});
