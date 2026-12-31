import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {linkedRecordListHref, linkedListReturnHref} from '../lib/linked-record-list';
import {detailBackHref} from '../lib/detail-navigation';
const require = createRequire(import.meta.url);
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
function load(file: string, navigation: string[]) {
  const exports: any = {};
  runInNewContext(ts.transpileModule(readFileSync(new URL(`../components/${file}.tsx`, import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText, {
    exports,
    require: (name: string) => {
      if (name === 'next-intl') return testIntl;
      if (name === 'next-intl/server') return testServerIntl;
      if (name === 'react') return {useId: () => 'filters', useState: (value: any) => [value, () => {}]};
      if (name === 'next/navigation') return {useRouter: () => ({push: (href: string) => navigation.push(href)})};
      if (name.endsWith('CompanyTimeZoneProvider')) return {useCompanyTimeZone: () => 'Europe/Rome'};
      if (name.endsWith('LinkedListContextFields')) return {__esModule: true, default: load('LinkedListContextFields', navigation)};
      if (name.startsWith('@/lib/')) return require(name.replace('@/', '../'));
      if (name.startsWith('@/components/') || name.startsWith('./')) return {__esModule: true, default: name};
      return require(name);
    },
  });
  return exports.default;
}
const drawerDefaults = {categories: [], employees: [], banks: [], paymentMethods: [], salesChannels: [], quickDateOptions: [['all', 'Tutti i periodi']], quickBillingPeriodOptions: [], quickDateFilter: 'all', quickBillingPeriodFilter: '', orderDateFromDefault: '', orderDateToDefault: '', creditDateFromDefault: '', creditDateToDefault: '', billingPeriodFromFilter: '', billingPeriodToFilter: ''};

for (const [component, path] of [['ExpenseFiltersDrawer', '/expenses'], ['IncomeFiltersDrawer', '/incomes']]) {
  test(path + ': resetting from the summary after closing a filtered list keeps the summary open', () => {
    const navigation: string[] = [];
    // Closing the list updates browser history without re-rendering the server filters.
    const tree = load(component, navigation)({...drawerDefaults, filters: {mobileList: '1', amount: '100'}});
    const all = nodes(tree);
    all.find(node => node.type === './FilterDrawer').props.actions.props.onReset();
    assert.deepEqual(navigation, [path]);
    assert.equal(all.some(node => node.props.name === 'mobileList' && node.props.value === '1'), false);
  });
}

for (const [component, kind, path, detail] of [
  ['ExpenseFiltersDrawer', 'supplier', '/expenses', '/suppliers/7?returnTo=%2Fsuppliers%3FsupplierQuick%3DAlfa'],
  ['ExpenseFiltersDrawer', 'employee', '/expenses', '/employees/7?returnTo=%2Femployees'],
  ['IncomeFiltersDrawer', 'customer', '/incomes', '/clients/7?returnTo=%2Fclients'],
] as const) {
  test(`${kind}: actual filter form preserves identity and return destination on submit and reset`, () => {
    const navigation: string[] = [];
    const url = new URL(linkedRecordListHref(kind, 7, detail), 'http://local');
    const filters = {...Object.fromEntries(url.searchParams), amount: '>100', mobileSort: 'amount_desc'};
    const tree = load(component, navigation)({...drawerDefaults, filters, listAction: true});
    const all = nodes(tree);
    const form = all.find(node => node.type === 'form');
    assert.equal(form.props.action, path);
    const context = nodes(form).find(node => typeof node.type === 'function');
    const hidden = nodes(context.type(context.props)).filter(node => node.type === 'input');
    const values = Object.fromEntries(hidden.map(node => [node.props.name, node.props.value]));
    assert.equal(values[`${kind}Id`], '7');
    assert.equal(values.listReturnTo, detail);
    const drawer = all.find(node => node.type === './FilterDrawer');
    drawer.props.actions.props.onReset();
    const reset = new URL(navigation[0], 'http://local');
    assert.equal(reset.pathname, path);
    assert.equal(reset.searchParams.get(`${kind}Id`), '7');
    assert.equal(reset.searchParams.get('listReturnTo'), detail);
    assert.equal(reset.searchParams.get('mobileList'), '1');
    assert.equal(reset.searchParams.get('dateQuick'), 'all');
    assert.equal(reset.searchParams.has('amount'), false);
    assert.equal(reset.searchParams.has('mobileSort'), false);
  });
  test(`${kind}: list → record detail → filtered list → originating detail survives URL round trips`, () => {
    const listHref = linkedRecordListHref(kind, 7, detail);
    const record = `${path}/42?${new URLSearchParams({returnTo: listHref})}`;
    const rawReturn = new URL(record, 'http://local').searchParams.get('returnTo')!;
    const back = detailBackHref(rawReturn, `${path}/42`, path);
    assert.equal(back, listHref);
    const refreshed = new URL(back, 'http://local');
    assert.equal(linkedListReturnHref(refreshed.searchParams.get('listReturnTo'), path), detail);
  });
}
