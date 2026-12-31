import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);

test('sortable tables become ready only after their initial order is applied before paint', () => {
  const layoutEffects: Function[] = [];
  const rows = [10, 30, 20].map(amount => ({getAttribute: (name: string) => name === 'data-sort-amount' ? String(amount) : null, amount, dataset: {}}));
  const body = {
    children: [...rows],
    querySelectorAll(selector: string) {return selector === 'tr[data-sort-row]' ? [...this.children] : [];},
    appendChild(row: typeof rows[number]) {this.children = this.children.filter(item => item !== row); this.children.push(row);},
  };
  const header = {getAttribute: () => 'number', classList: {add() {}, remove() {}}, setAttribute() {}, tabIndex: -1};
  const table = {dataset: {defaultSort: 'amount', defaultSortDir: 'desc'} as Record<string, string>,
    tBodies: {item: () => body}, querySelector: () => header, querySelectorAll: () => [header]};
  const exports: any = {};
  const source = ts.transpileModule(readFileSync(new URL('../components/SortableTableController.tsx', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  runInNewContext(source, {exports, document: {querySelectorAll: () => [table], addEventListener() {}, removeEventListener() {}},
    require: (name: string) => {
      if (name === 'next-intl') return testIntl;
      if (name === 'react') return {useLayoutEffect: (fn: Function) => layoutEffects.push(fn), useEffect() {throw new Error('Initial preparation must run before paint');}, useRef: () => ({current: []})};
      if (name === 'next/navigation') return {useSearchParams: () => new URLSearchParams()};
      return require(name.startsWith('@/lib/') ? name.replace('@/', '../') : name);
    },
  });
  exports.default();
  assert.equal(table.dataset.sortReady, undefined);
  assert.deepEqual(body.children.map(row => row.amount), [10, 30, 20]);
  layoutEffects.forEach(effect => effect());
  assert.equal(table.dataset.sortReady, 'true');
  assert.deepEqual(body.children.map(row => row.amount), [30, 20, 10]);
});
