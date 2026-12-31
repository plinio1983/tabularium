import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];

for (const filter of ['receipts', 'fiscal'] as const) {
  test(`${filter}: switch changes before navigation completes and preserves the other filter`, () => {
    const query = new URLSearchParams('dateQuick=all&incomeType=receipts&fiscal=yes&customerQuick=banco');
    let optimistic: boolean | undefined;
    let navigated = '';
    let stateAtNavigation: boolean | undefined;
    const exports: any = {};
    const source = ts.transpileModule(readFileSync(new URL('../components/IncomeTypeSwitch.tsx', import.meta.url), 'utf8'), {
      compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
    }).outputText;
    runInNewContext(source, {exports, URLSearchParams, require: (name: string) => {
      if (name === 'next-intl') return testIntl;
      if (name === 'react') return {useOptimistic: (base: boolean) => [optimistic ?? base, (next: boolean) => {optimistic = next;}], useTransition: () => [false, (fn: Function) => fn()]};
      if (name === 'next/navigation') return {useSearchParams: () => query, useRouter: () => ({push: (url: string) => {stateAtNavigation = optimistic; navigated = url;}})};
      return require(name);
    }});
    const input = () => nodes(exports.default({filter})).find(node => node.type === 'input');
    assert.equal(input().props.checked, true);
    input().props.onChange({currentTarget: {checked: false}});
    assert.equal(stateAtNavigation, false);
    assert.equal(input().props.checked, false);
    const params = new URL(navigated, 'http://localhost').searchParams;
    assert.equal(params.get(filter === 'fiscal' ? 'fiscal' : 'incomeType'), null);
    assert.equal(params.get(filter === 'fiscal' ? 'incomeType' : 'fiscal'), filter === 'fiscal' ? 'receipts' : 'yes');
    assert.equal(params.get('customerQuick'), 'banco');
    assert.equal(query.get('fiscal'), 'yes', 'navigation has not completed yet');
  });
}

test('current-month report switch changes before navigation finishes', () => {
  let optimistic: boolean | undefined;
  let stateAtNavigation: boolean | undefined;
  const exports: any = {};
  const source = ts.transpileModule(readFileSync(new URL('../components/ReportCurrentMonthSwitch.tsx', import.meta.url), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
  }).outputText;
  runInNewContext(source, {exports, require: (name: string) => {
      if (name === 'next-intl') return testIntl;
    if (name === 'react') return {useOptimistic: (base: boolean) => [optimistic ?? base, (next: boolean) => {optimistic = next;}], useTransition: () => [false, (fn: Function) => fn()]};
    if (name === 'next/navigation') return {usePathname: () => '/months/2026/12', useSearchParams: () => new URLSearchParams('period=year'), useRouter: () => ({replace: () => {stateAtNavigation = optimistic;}})};
    if (name.startsWith('@/')) return require(name.replace('@/', '../'));
    return require(name);
  }});
  const input = () => nodes(exports.default({checked: false})).find(node => node.type === 'input');
  input().props.onChange({currentTarget: {checked: true}});
  assert.equal(stateAtNavigation, true);
  assert.equal(input().props.checked, true);
});
