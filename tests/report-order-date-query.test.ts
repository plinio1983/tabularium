import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = ts.transpileModule(readFileSync(new URL('../lib/reports.ts', import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
}).outputText;

test('report annuale e dashboard riconciliano competenza, residui e utile netto', async () => {
  const queries: any[] = [];
  const records = [
    {id: 1, amount: 244, year: 2026, month: 11, receivedDate: new Date('2026-11-01'), expenseType: 'STANDARD', isDeclared: true, vatRate: 22, payments: []},
    {id: 2, amount: 100, year: 2026, month: 11, receivedDate: new Date('2026-11-30'), expenseType: 'STANDARD', isDeclared: false, vatRate: 0, payments: [{amount: 50, paymentDate: new Date('2026-12-01')}]},
  ];
  const exports: any = {};
  runInNewContext(source, {exports, Date, Intl, require: (name: string) => {
    if (name === './prisma') return {prisma: {
      income: {findMany: async () => [{id: 1, amount: 1220, isFiscal: true, vatRate: 22, billingYear: 2026, billingMonth: 11, isCredited: false, credits: [{amount: 220, creditDate: new Date('2026-12-01')}]}]},
      expense: {findMany: async (args: unknown) => {queries.push(args); return records;}},
    }};
    return require(`../lib/${name.slice(2)}`);
  }});
  const dashboard = await exports.getPeriodSummary([{year: 2026, month: 11}], {workspaceId: 1, companyId: 2, timeZone: 'Europe/Rome'});
  const report = await exports.getPeriodReport([{year: 2026, month: 11}], 1, 'overall', 2, 'Europe/Rome');
  assert.equal(report.totals.totalExpenses, 344);
  assert.equal(report.summary.speseTotali, dashboard.speseTotali);
  assert.equal(report.summary.nonSaldato, dashboard.nonSaldato);
  assert.equal(report.summary.utileNetto, dashboard.utileNetto);
  assert.equal(report.summary.nonAccreditato, 1000);
  assert.equal(report.summary.nonAccreditato, dashboard.nonAccreditato);
  const query = queries[queries.length - 1];
  assert.equal(query.where.workspaceId, 1);
  assert.equal(query.where.companyId, 2);
  assert.equal(query.where.OR[0].year, 2026);
  assert.equal(query.where.OR[0].month, 11);
  assert.equal(query.where.payments, undefined);
  assert.equal(query.include.payments.where, undefined);
});
