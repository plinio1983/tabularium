import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {employeeSearchWhere, matchesPartySearch} from '../lib/entity-list-search';
import {clientsCsv, employeesCsv, suppliersCsv} from '../lib/entity-csv-export';
const require = createRequire(import.meta.url);
function load(file: string, mocks: Record<string, unknown>) {
  const url = new URL(`../${file}`, import.meta.url);
  const exports: any = {};
  const source = ts.transpileModule(readFileSync(url, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText;
  runInNewContext(source, {exports, URL, URLSearchParams, Date, require: (name: string) => name === 'next-intl' ? testIntl : mocks[name] ?? (name.startsWith('@/') ? require(name.replace('@/', '../')) : name.startsWith('./') ? require(new URL(name, url).pathname) : require(name))});
  return exports;
}
const party = (id: number, alias: string): any => ({id, businessName: `Azienda ${id}`, alias, email: null, vatNumber: null, taxCodeSdi: null, pec: null, iban: null, swift: null, internalNotes: '=formula', defaultVatRate: null});

for (const entity of ['suppliers', 'clients'] as const) {
  test(`${entity}: all matching rows are exported independently of supplied selected IDs`, async () => {
    let query: any;
    const records = [party(1, 'Team'), party(2, 'Altro'), party(3, 'TEAM')];
    const model = {findMany: async (args: unknown) => {query = args; return records;}};
    const module = load('lib/entity-search-export.ts', {'./prisma': {prisma: {supplier: model, customer: model}}, './entity-list-search': {employeeSearchWhere, matchesPartySearch}, './entity-csv-export': {clientsCsv, suppliersCsv, employeesCsv}});
    const result = await module.entitySearchExportCsv(entity, 21, 32, new URLSearchParams('alias=team&ids=2'));
    assert.equal(result.count, 2);
    assert.equal(result.csv.trimEnd().split('\r\n').length, 3);
    assert.equal(query.where.workspaceId, 21);
    assert.equal(query.where.id, undefined);
    assert.equal(query.take, undefined);
    assert.ok(result.csv.includes("'=formula"));
  });
}

test('employee export uses the same scoped name, status and date filters as the list', async () => {
  let query: any;
  const module = load('lib/entity-search-export.ts', {'./prisma': {prisma: {employee: {findMany: async (args: unknown) => {query = args; return [{id: 4, firstName: 'Mario', lastName: 'Rossi', status: 'ACTIVE'}];}}}}, './entity-list-search': {employeeSearchWhere, matchesPartySearch}, './entity-csv-export': {clientsCsv, suppliersCsv, employeesCsv}});
  const result = await module.entitySearchExportCsv('employees', 21, 32, new URLSearchParams('search=Mario+Rossi&status=ACTIVE&hiredFrom=2025-01-01&hiredTo=2026-12-31&ids=999'));
  assert.equal(result.count, 1);
  assert.equal(query.where.workspaceId, 21);
  assert.equal(query.where.companyId, 32);
  assert.equal(query.where.status, 'ACTIVE');
  assert.equal(query.where.hiredAt.gte.toISOString(), '2025-01-01T00:00:00.000Z');
  assert.equal(query.where.hiredAt.lte.toISOString(), '2026-12-31T23:59:59.999Z');
  assert.equal(query.where.AND.length, 2);
  assert.equal(query.where.id, undefined);
  assert.ok(result.csv.includes('Mario'));
});

test('party filters preserve accents, whitespace handling and client SWIFT matching', () => {
  assert.equal(matchesPartySearch({...party(1, ' Team '), swift: 'ABC'}, {alias: ' TEAM ', swift: 'abc'}, 'clients'), true);
  assert.equal(matchesPartySearch(party(1, 'Team'), {alias: 'Other'}, 'suppliers'), false);
  assert.equal(matchesPartySearch({...party(1, 'Team'), swift: 'DEF'}, {swift: 'abc'}, 'clients'), false);
});

for (const entity of ['suppliers', 'clients', 'employees']) {
  test(`${entity}: full export button discards selected IDs and retains search filters`, () => {
    const Button = load('components/SearchExportButton.tsx', {}).default;
    const tree = Button({entity, returnTo: encodeURIComponent(`/${entity}?businessName=Alfa&ids=9&bulkAction=delete&saved=ok`)});
    const url = new URL(tree.props.href, 'http://localhost');
    assert.equal(url.pathname, `/api/exports/${entity}`);
    assert.equal(url.searchParams.get('businessName'), 'Alfa');
    assert.equal(url.searchParams.has('ids'), false);
    assert.equal(url.searchParams.has('bulkAction'), false);
    assert.notEqual(tree.props['aria-disabled'], 'true');
  });
}

test('employee selected export scopes IDs to the current workspace and company', async () => {
  let query: any;
  const api = load('app/api/exports/[entity]/route.ts', {
    '@/lib/auth': {workspaceOperationalRoles: [], getWorkspaceApiAccess: async () => ({ok: true, current: {workspace: {id: 21}, company: {id: 32, timeZone: 'Europe/Rome'}}})},
    '@/lib/prisma': {prisma: {employee: {findMany: async (args: unknown) => {query = args; return [{id: 4, firstName: 'Mario', lastName: 'Rossi', status: 'ACTIVE'}];}}}},
  });
  const body = new FormData(); body.append('ids', '4'); body.append('ids', '4');
  const response = await api.POST(new Request('http://localhost/api/exports/employees', {method: 'POST', body}), {params: Promise.resolve({entity: 'employees'})});
  assert.equal(response.status, 200);
  assert.equal(query.where.workspaceId, 21);
  assert.equal(query.where.companyId, 32);
  assert.deepEqual(Array.from(query.where.id.in), [4]);
  assert.ok((await response.text()).includes('Mario'));
});

for (const entity of ['suppliers', 'clients', 'employees'] as const) {
  test(`${entity}: GET export is available with no selection and preserves filters on empty results`, async () => {
    let input: any[] = [];
    const api = load('app/api/exports/[entity]/route.ts', {
      '@/lib/auth': {workspaceOperationalRoles: [], getWorkspaceApiAccess: async () => ({ok: true, current: {workspace: {id: 21}, company: {id: 32, timeZone: 'Europe/Rome'}}})},
      '@/lib/entity-search-export': {entitySearchExportCsv: async (...args: any[]) => {input = args; return {count: 0, csv: ''};}},
    });
    const response = await api.GET(new Request(`http://localhost/api/exports/${entity}?businessName=Alfa`), {params: Promise.resolve({entity})});
    assert.equal(response.status, 303);
    const url = new URL(response.headers.get('Location')!);
    assert.equal(url.pathname, `/${entity}`);
    assert.equal(url.searchParams.get('businessName'), 'Alfa');
    assert.equal(url.searchParams.get('error'), 'export_empty');
    assert.equal(input[0], entity);
    assert.equal(input[1], 21);
    assert.equal(input[2], 32);
  });
}
