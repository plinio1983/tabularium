import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const compile = (path: string) => ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText;
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];

for (const success of [true, false]) {
  test(`employee switch animates immediately and ${success ? 'refreshes after saving' : 'restores state on failure'}`, async () => {
    const states: any[] = [];
    let index = 0, refreshed = 0;
    const sending = {current: false};
    let finish!: (value: any) => void;
    let request: any;
    const response = new Promise(resolve => {finish = resolve;});
    const exports: any = {};
    runInNewContext(compile('../components/EmployeeStateSwitch.tsx'), {exports, FormData, fetch: (_url: string, options: any) => {request = options; return response;}, require: (name: string) => {
      if (name === 'react') return {useState(initial: unknown) {const slot = index++; if (!(slot in states)) states[slot] = initial; return [states[slot], (value: unknown) => {states[slot] = value;}];}, useRef: () => sending, useEffect() {}};
      if (name === 'next/navigation') return {useRouter: () => ({refresh: () => {refreshed++;}})};
      if (name === 'next-intl') return testIntl;
      return require(name);
    }});
    const render = () => {index = 0; return nodes(exports.default({id: 42, active: true}));};
    render().find(node => node.type === 'button' && node.props.children === 'Sospeso').props.onClick();
    let tree = render();
    assert.ok(tree.some(node => node.props.className?.includes('report-sliding-toggle')));
    assert.equal(tree.find(node => node.props.children === 'Sospeso').props['aria-pressed'], true);
    assert.ok(tree.filter(node => node.type === 'button').every(node => node.props.disabled));
    assert.equal(request.body.get('_action'), 'deactivate');
    finish({ok: success, json: async () => success ? {ok: true, active: false} : {error: 'Salvataggio fallito'}});
    await new Promise(resolve => setImmediate(resolve));
    tree = render();
    assert.equal(tree.find(node => node.props.children === 'Sospeso').props['aria-pressed'], success);
    assert.equal(refreshed, success ? 1 : 0);
    if (!success) assert.ok(tree.some(node => node.props.role === 'alert'));
  });
}

test('employee state endpoint confirms the saved state as JSON and retains company scoping', async () => {
  let lookup: any, update: any;
  const exports: any = {};
  runInNewContext(compile('../app/api/employees/[id]/route.ts'), {exports, URL, require: (name: string) => {
    if (name === 'next/server') return {NextResponse: {json: (body: any) => body}};
    if (name === '@/lib/auth') return {workspaceOperationalRoles: [], getWorkspaceApiAccess: async () => ({ok: true, current: {workspace: {id: 3}, company: {id: 4}, user: {id: 5}}})};
    if (name === '@/lib/prisma') return {prisma: {employee: {findFirst: async (args: any) => {lookup = args; return {id: 42};}, update: async (args: any) => {update = args;}}}};
    if (name === '@/lib/audit') return {writeAuditLog: async () => {}};
    if (name.startsWith('@/')) return require(name.replace('@/', '../'));
    return require(name);
  }});
  const body = new FormData(); body.set('_action', 'deactivate');
  const result = await exports.POST(new Request('https://example.test/api/employees/42', {method: 'POST', headers: {accept: 'application/json'}, body}), {params: Promise.resolve({id: '42'})});
  assert.equal(lookup.where.workspaceId, 3);
  assert.equal(lookup.where.companyId, 4);
  assert.equal(update.data.status, 'INACTIVE');
  assert.equal(result.ok, true);
  assert.equal(result.active, false);
});
