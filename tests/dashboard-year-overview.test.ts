import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {completedReportPeriods} from '../lib/reports';

const source = ts.transpileModule(readFileSync(new URL('../app/api/dashboard/fiscal-summary/route.ts', import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
}).outputText;

test('andamento anno: mesi conclusi e stesso ambito aziendale per entrambi i riepiloghi', async () => {
  const calls: any[] = [];
  const exports: any = {};
  runInNewContext(source, {exports, URL, require: (name: string) => {
    if (name === 'next/server') return {NextResponse: {json: (body: unknown) => body}};
    if (name === '@/lib/auth') return {getWorkspaceContext: async () => ({workspace: {id: 4}, company: {id: 7, timeZone: 'Europe/Rome'}})};
    if (name === '@/lib/reports') return {
      completedReportPeriods: (periods: any[]) => completedReportPeriods(periods, new Date('2026-08-15T12:00:00Z'), 'Europe/Rome'),
      getDashboardCashPeriodSummary: async (...args: any[]) => {calls.push(args); return {incassoTotale: 120};},
      getPeriodSummary: async (...args: any[]) => {calls.push(args); return {incassoFiscale: 100};},
    };
    throw new Error(name);
  }});
  const response = await exports.GET({url: 'https://example.test/api/dashboard/fiscal-summary?type=yearOverview&year=2026'});
  assert.deepEqual(Array.from(response.periods, (period: any) => period.month), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(response.overallTotals.incassoTotale, 120);
  assert.equal(response.fiscalTotals.incassoFiscale, 100);
  assert.equal(calls[0][1], 4);
  assert.equal(calls[0][2], 7);
  assert.equal(calls[0][3], 'Europe/Rome');
  assert.equal(calls[1][1].workspaceId, 4);
  assert.equal(calls[1][1].companyId, 7);
  assert.equal(calls[1][1].timeZone, 'Europe/Rome');
});
