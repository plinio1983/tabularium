import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import ts from 'typescript';
const require = createRequire(import.meta.url);

test('new recurring expense opens its complete form outside the hidden mobile toolbar', () => {
  const states: unknown[] = [];
  let index = 0;
  const listeners = new Map<string, Function>();
  const body = {};
  const portals: any[] = [];
  const exports: any = {};
  const code = ts.transpileModule(readFileSync(new URL('../components/NewRecurringExpensePanel.tsx', import.meta.url), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
  }).outputText;
  runInNewContext(code, {exports, URL, window: {location: {href: 'https://example.test/recurring-expenses'}}, document: {
    body, addEventListener: (name: string, handler: Function) => listeners.set(name, handler), removeEventListener() {}
  }, require: (name: string) => {
   if (name === 'next-intl') return testIntl;
   if (name === 'next-intl/server') return testServerIntl;
    if (name === 'react') return {useState(initial: unknown) {const i = index++; if (!(i in states)) states[i] = initial; return [states[i], (value: unknown) => {states[i] = value;}];}, useEffect(fn: Function) {fn();}};
    if (name === 'react-dom') return {createPortal(tree: any, target: unknown) {portals.push({tree, target}); return tree;}};
    if (name.endsWith('RecurringExpenseForm')) return {default: 'RecurringExpenseForm'};
    if (name.endsWith('BackTrigger')) return {default: 'BackTrigger'};
    if (name.endsWith('/flash')) return {flashParamNames: []};
    return require(name);
  }});
  const props = {categories: [], banks: [], paymentMethods: [], suppliers: [], employees: []};
  exports.default(props);
  listeners.get('click')!({target: {closest: () => ({})}, preventDefault() {}});
  index = 0;
  exports.default(props);
  assert.equal(portals.length, 1);
  assert.equal(portals[0].target, body);
  const modal = portals[0].tree;
  assert.equal(modal.props.role, 'dialog');
  const form = modal.props.children.props.children.find((child: any) => child.type === 'RecurringExpenseForm');
  assert.ok(form);
  assert.equal(form.props.separateMobileTypeStep, true);
  assert.equal(form.props.action, '/api/recurring-expenses?returnTo=%2Frecurring-expenses');
});
