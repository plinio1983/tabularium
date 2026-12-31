import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(file: string, mocks: Record<string, unknown>, globals = {}) {
  const exports: any = {};
  const source = ts.transpileModule(readFileSync(new URL(`../components/${file}.tsx`, import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText;
  runInNewContext(source, {exports, require: (name: string) => name === 'next-intl' ? testIntl : name === 'next-intl/server' ? testServerIntl : mocks[name] ?? require(name), ...globals});
  return exports.default;
}

test('only the original desktop list mounts above 760px and viewport changes replace it with the mobile list', () => {
  let mobileViewport = false;
  let onChange: Function | undefined;
  let unsubscribe: Function | undefined;
  const media = {get matches() {return mobileViewport;}, addEventListener(_name: string, listener: Function) {onChange = listener;}, removeEventListener() {onChange = undefined;}};
  const List = load('ResponsiveIncomeList', {react: {...require('react'), useSyncExternalStore(subscribe: Function, snapshot: Function) {
    unsubscribe = subscribe(() => {});
    return snapshot();
  }}}, {window: {matchMedia: () => media}});
  const desktop = {id: 'original-desktop'}, mobile = {id: 'new-mobile'};
  const first = List({desktop, mobile});
  assert.equal(first.props.children, desktop);
  assert.equal(first.key, 'desktop');
  assert.ok(onChange);
  mobileViewport = true;
  onChange!();
  const second = List({desktop, mobile});
  assert.equal(second.props.children, mobile);
  assert.equal(second.key, 'mobile');
  assert.notEqual(first.key, second.key, 'changing viewport remounts selection controllers and forms');
  unsubscribe!();
  assert.equal(onChange, undefined);
});

test('server rendering shows a neutral placeholder without exposing the wrong viewport list', () => {
  const List = load('ResponsiveIncomeList', {react: {...require('react'), useSyncExternalStore(_subscribe: Function, _snapshot: Function, serverSnapshot: Function) {return serverSnapshot();}}});
  const desktop = {id: 'original'};
  const pending = List({desktop, mobile: {id: 'mobile'}});
  assert.equal(pending.props.className, 'stable-list-placeholder');
  assert.equal(pending.props['aria-busy'], 'true');
  assert.equal(pending.props.role, 'status');
  assert.ok(pending.props.children.every((child: unknown) => child !== desktop));
});

test('both viewport lists receive receipts while only one list mounts', () => {
  const List = load('IncomeListViews', {
    '@/components/IncomesList': {default: 'original-desktop'},
    '@/components/MobileIncomesList': {default: 'new-mobile'},
    '@/components/ResponsiveIncomeList': {default: 'responsive'},
  });
  const receipts = [{id: 42}], incomes = [{id: 12}];
  const views = List({receipts, incomes, individualReceipts: true, returnTo: '/incomes'});
  assert.equal(views.props.desktop.type, 'original-desktop');
  assert.equal(views.props.desktop.props.receipts, receipts);
  assert.equal(views.props.desktop.props.individualReceipts, true);
  assert.equal(views.props.desktop.props.incomes, incomes);
  assert.equal(views.props.mobile.type, 'new-mobile');
  assert.equal(views.props.mobile.props.receipts, receipts);
});
