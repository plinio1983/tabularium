import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const source = ts.transpileModule(readFileSync(new URL('../lib/reports.ts', import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}
}).outputText;
const date = (value: string) => new Date(value);
const expense = (change: object = {}) => ({id: 1, amount: 200, year: 2026, month: 9, receivedDate: date('2026-09-10'), dueDate: date('2026-10-01'), isDeclared: false, vatRate: 0, expenseType: 'STANDARD', payments: [], ...change});
const income = <T extends object>(change: T) => ({id: 1, amount: 100, incomeType: 'STANDARD', billingYear: 2026, billingMonth: 9, isCredited: false, isFiscal: false, vatRate: 0, credits: [], ...change});
function setup(incomes: any[], expenses: any[]) {
  const queries: any[] = [];
  const exports: any = {};
  const within = (value: Date, range: {gte: Date; lt: Date}) => value >= range.gte && value < range.lt;
  runInNewContext(source, {exports, Date, Intl, require: (name: string) => {
    if (name === './prisma') return {prisma: {
      income: {findMany: async (args: any) => {
        queries.push(args);
        const range = args.where.credits.some.creditDate;
        return incomes.filter(row => row.credits.some((credit: any) => within(credit.creditDate, range))).map(row => ({...row, credits: row.credits.filter((credit: any) => within(credit.creditDate, range))}));
      }},
      expense: {findMany: async (args: any) => {
        queries.push(args);
        const paymentRange = args.where.OR[0].payments.some.paymentDate;
        const orderRange = args.where.OR[1].receivedDate;
        return expenses.filter(row => within(row.receivedDate, orderRange) || row.payments.some((payment: any) => within(payment.paymentDate, paymentRange)));
      }}
    }};
    return require(`../lib/${name.slice(2)}`);
  }});
  return {queries, summary: (periods = [{year: 2026, month: 11}]) => exports.getDashboardCashPeriodSummary(periods, 21, 32, 'Europe/Rome')};
}

test('dashboard counts credits and payments in the period, even for older documents, without unpaid nominal amounts', async () => {
  const app = setup([income({credits: [{amount: 30, creditDate: date('2026-11-15T12:00:00Z')}, {amount: 70, creditDate: date('2026-12-15T12:00:00Z')}]}), income({id: 2, amount: 500})], [
    expense({payments: [{amount: 50, paymentDate: date('2026-11-01')}, {amount: 75, paymentDate: date('2026-12-01')}]}),
    expense({id: 2, amount: 300, year: 2026, month: 11, receivedDate: date('2026-11-10')})
  ]);
  const totals = await app.summary();
  assert.equal(totals.incassoTotale, 30);
  assert.equal(totals.speseTotali, 50);
  assert.equal(totals.utileNetto, -20);
  assert.equal(totals.nonAccreditato, 0);
  assert.equal(totals.nonSaldato, 300);
  assert.equal(totals.fattureScaduteCount, 1);
  assert.equal(app.queries[0].where.workspaceId, 21);
  assert.equal(app.queries[1].where.companyId, 32);
  assert.equal(app.queries[0].where.credits.some.creditDate.gte.toISOString(), '2026-10-31T23:00:00.000Z');
  assert.equal(app.queries[1].where.OR[0].payments.some.paymentDate.gte.toISOString(), '2026-11-01T00:00:00.000Z');
});

test('partial mixed receipts and VAT on partial payments are proportional to actual movements', async () => {
  const original = income({incomeType: 'CASH_REGISTER', isFiscal: true, receiptFiscalAmount: 60, receiptVatAmount: 10, credits: [{amount: 20, creditDate: date('2026-11-10T12:00:00Z')} ]});
  const totals = await setup([original], [expense({amount: 122, isDeclared: true, vatRate: 22, payments: [{amount: 61, paymentDate: date('2026-11-10')}]})]).summary();
  assert.equal(totals.incassoFiscale, 12);
  assert.equal(totals.incassoNonFiscale, 8);
  assert.equal(totals.ivaGenerataIncassi, 2);
  assert.equal(totals.speseTotali, 61);
  assert.equal(totals.ivaDetraibileSpese, 11);
  assert.equal(original.amount, 100);
  assert.equal(original.receiptFiscalAmount, 60);
});

test('empty periods produce no cash movements and do not query the database', async () => {
  const app = setup([], []);
  const totals = await app.summary([]);
  assert.equal(totals.incassoTotale, 0);
  assert.equal(totals.speseTotali, 0);
  assert.equal(app.queries.length, 0);
});
