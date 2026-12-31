import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {exportReport} from '../lib/export-report';
import {exportSet} from '../lib/export-data';
import {expensesCsv} from '../lib/record-csv-export';

const require = createRequire(import.meta.url);
const code = ts.transpileModule(readFileSync(new URL('../app/api/exports/[entity]/route.ts', import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
}).outputText;

function setup(language = 'it') {
  const calls: any[] = [];
  const records = [1, 2].map(id => ({
    id, startDate: new Date('2026-01-02'), customer: {businessName: 'Cliente ' + id},
    salesChannel: {name: 'Sito'}, incomeCategory: {name: 'Ricavi'}, description: 'Abbonamento',
    amount: '123.45', cadence: 'MONTHLY', isActive: true, vatRate: '22', creditDay: 15,
  }));
  const db = {recurringIncome: {findMany: async (args: any) => {
    calls.push(args);
    return records.filter(item => !args.where.id || args.where.id.in.includes(item.id));
  }}};
  const api: any = {};
  runInNewContext(code, {exports: api, URL, require: (name: string) => {
    if (name === '@/lib/auth') return {getWorkspaceApiAccess: async () => ({ok: true, current: {
      user: {language}, workspace: {id: 5}, company: {name: 'Società di prova', id: 8, timeZone: 'Europe/Rome'},
    }})};
    if (name === '@/lib/prisma') return {prisma: db};
    if (name === '@/lib/search-export' || name === '@/lib/entity-search-export') return {};
    return require(name);
  }});
  return {calls, send(query: string, body?: string) {
    const method = body ? 'POST' : 'GET';
    const req = new Request('http://localhost/api/exports/recurring-incomes?' + query, {
      method, body: body ? new URLSearchParams(body) : undefined,
    });
    return api[method](req, {params: Promise.resolve({entity: 'recurring-incomes'})}) as Promise<Response>;
  }};
}

test('Ricorrenze: conteggio e download filtrati condividono ambito, filtri e ordine della tabella', async () => {
  const {calls, send} = setup();
  const query = 'search=Abbonamento&isActive=true&cadence=MONTHLY';
  assert.deepEqual(await (await send(query + '&format=count')).json(), {count: 2});
  const csv = await (await send(query, 'scope=search&order=2,1&format=csv')).text();
  assert.match(csv, /Cliente 2[\s\S]*Cliente 1/);
  assert.equal(calls[0].where.workspaceId, 5);
  assert.equal(calls[0].where.companyId, 8);
  assert.equal(calls[0].where.cadence, 'MONTHLY');
  assert.equal(calls[0].where.isActive, true);
  assert.deepEqual(calls[1].where, calls[0].where);
  const pdf = await send(query + '&format=pdf');
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  assert.match(pdf.headers.get('content-disposition')!, /attachment;.*\.pdf/);
  const bytes = Buffer.from(await pdf.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  assert.match(bytes.subarray(-20).toString(), /%%EOF/);
});

test('Selezione: entrambi i formati deduplicano gli ID e non scaricano risultati parziali', async () => {
  const {calls, send} = setup();
  for (const format of ['csv', 'pdf']) {
    const response = await send('', 'ids=2&ids=2&format=' + format);
    assert.equal(response.status, 200);
    assert.deepEqual(Array.from(calls.at(-1).where.id.in), [2]);
    assert.equal(calls.at(-1).where.companyId, 8);
    if (format === 'csv') assert.doesNotMatch(await response.text(), /Cliente 1/);
    else assert.equal(response.headers.get('content-type'), 'application/pdf');
    assert.equal((await send('', 'ids=1&ids=99&format=' + format)).status, 404);
    assert.equal((await send('', 'format=' + format)).status, 400);
  }
  assert.equal((await send('format=html')).status, 400);
});

test('PDF spese: residui in centesimi e priorità di scadenza, senza compensare le eccedenze', () => {
  const row = {amount: '100.30', dueDate: new Date('2026-01-05'), receivedDate: null};
  const data = exportSet('expenses', [
    {...row, payments: [{amount: '0.10'}, {amount: '0.20'}]},
    {...row, payments: [{amount: '101.00'}]},
  ] as unknown as Parameters<typeof expensesCsv>[0], expensesCsv);
  const report = exportReport(data, '2026-01-06', 'Europe/Rome');
  assert.deepEqual(report.rows.map(r => r.slice(-2)), [[10000, 'Scaduto'], [0, 'Pagato']]);
  assert.deepEqual(report.totals?.map(t => t[1]), [20060, 10130, 10000]);
});

test('CSV e PDF distinguono importo fatturato, da fatturare e residuo di pagamento', () => {
  const rows = [{amount: '100.30', receivedDate: null, dueDate: null, invoiceStatus: 'PARZIALE',
    invoicedAmount: '60.29', payments: [], year: 2026, month: 9}] as unknown as Parameters<typeof expensesCsv>[0];
  const csv = expensesCsv(rows);
  assert.match(csv, /Importo fattura/);
  assert.match(csv, /60,29.*40,01/);
  const report = exportReport(exportSet('expenses', rows, expensesCsv), '2026-09-10', 'Europe/Rome');
  assert.match(String(report.rows[0][2]), /Fatturato 60,29.*Da fatturare 40,01/);
  assert.equal(report.rows[0].at(-2), 10030);
});

test('English exports preserve user text, dates, totals and raw record order', () => {
  const rows = [{amount: '123.45', receivedDate: null, dueDate: null, description: 'Spese', paymentStatus: 'DA_PAGARE',
    invoiceStatus: 'PARZIALE', invoicedAmount: '60.29', payments: [], year: 2026, month: 9}] as unknown as Parameters<typeof expensesCsv>[0];
  const data = exportSet('expenses', rows, expensesCsv);
  const csv = data.csvFor('en');
  assert.match(csv, /"Reference date";"Due date"/);
  assert.match(csv, /"Spese".*"123.45".*"Partially invoiced".*"60.29";"63.16";"Unpaid"/);
  const report = exportReport(data, '2026-09-10', 'Europe/Rome', 'en');
  assert.match(String(report.rows[0][2]), /Spese · Invoiced €60.29 · To invoice €63.16/);
  assert.equal(report.rows[0].at(-1), 'Pending');
  assert.deepEqual(report.totals?.[0], ['Total expenses', 12345]);
});

test('CSV export uses the active user language while keeping the same selection', async () => {
  const prior = process.env.ENABLE_MULTILINGUAL;
  try {
    process.env.ENABLE_MULTILINGUAL = 'true';
    const {send} = setup('en');
    const response = await send('', 'ids=1&format=csv');
    const csv = await response.text();
    assert.match(csv, /"Start date";"End date";"Frequency"/);
    assert.match(csv, /"Cliente 1"/);
    assert.doesNotMatch(csv, /"Cliente 2"/);
    assert.match(csv, /"123.45"/);
  } finally {
    if (prior === undefined) delete process.env.ENABLE_MULTILINGUAL;
    else process.env.ENABLE_MULTILINGUAL = prior;
  }
});
