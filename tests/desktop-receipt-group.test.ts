import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const react = require('react');

function setup() {
  let expanded = false, mounted = false, groupContext: any;
  const stored = new Map<string, string>();
  const listeners = new Set<Function>();
  const exports: any = {};
  const source = ts.transpileModule(readFileSync(new URL('../components/DesktopReceiptGroup.tsx', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText;
  runInNewContext(source, {exports, Event,
    sessionStorage: {getItem: (key: string) => stored.get(key), setItem: (key: string, value: string) => stored.set(key, value)},
    window: {addEventListener: (_: string, fn: Function) => listeners.add(fn), removeEventListener() {}, dispatchEvent: (event: Event) => {if (event.type === 'income-receipts:expand') listeners.forEach(fn => fn());}},
    require: (name: string) => name === 'next-intl' ? testIntl : name === 'react' ? {...react,
      useState: () => [expanded, (value: boolean) => {expanded = value;}], useRef: () => ({current: null}),
      useEffect: (fn: Function) => {if (!mounted) {mounted = true; fn();}}, useLayoutEffect: (fn: Function) => fn(),
      useContext: () => groupContext,
    } : name.startsWith('@/') ? require(name.replace('@/', '../')) : require(name),
  });
  const classes = ['cell-option', 'cell-billing-period', 'cell-order-date', 'cell-category', 'cell-supplier', 'cell-fiscal', 'cell-amount', 'cell-description', 'cell-credit-state', 'cell-invoice-state', 'cell-order-date'];
  const row = (key: string) => react.createElement('tr', {key, className: 'clickable-desktop-row'}, classes.map(className => react.createElement('td', {className, key: className}, 'value')));
  const summary = row('summary'), members = [row('one'), row('two')];
  const render = () => {
    const tree = exports.default({groupKey: 'group', storageKey: 'origin', summary, children: members});
    groupContext = tree.props.value;
    return [tree.props.children[0], ...tree.props.children[1]];
  };
  return {render, stored, summary, members,
    clickDescription() {
      let prevented = false, stopped = false;
      const link = exports.DesktopReceiptDescription({children: 'Vendita'});
      link.props.onClick({preventDefault() {prevented = true;}, stopPropagation() {stopped = true;}});
      assert.equal(prevented, true); assert.equal(stopped, true);
      return link;
    },
    link() {return exports.DesktopReceiptDescription({children: 'Vendita'});},
  };
}

test('description links replace the cumulative row with members and collapse back from any member', () => {
  const app = setup();
  let rows = app.render();
  assert.equal(rows[0].props.hidden, false);
  assert.ok(rows.slice(1).every(row => row.props.hidden));
  assert.equal(app.link().props['aria-expanded'], false);
  app.clickDescription(); rows = app.render();
  assert.equal(rows[0].props.hidden, true);
  assert.ok(rows.slice(1).every(row => row.props.hidden === false));
  assert.equal(app.link().props['aria-expanded'], true);
  app.clickDescription(); rows = app.render();
  assert.equal(rows[0].props.hidden, false);
  assert.ok(rows.slice(1).every(row => row.props.hidden));
});

test('expansion preserves every existing cell class and body cell content', () => {
  const app = setup();
  const rows = app.render();
  const original = [app.summary, ...app.members];
  for (let i = 0; i < rows.length; i++) {
    assert.equal(rows[i].props.children, original[i].props.children);
    assert.equal(rows[i].props.className, original[i].props.className);
  }
  app.clickDescription();
  for (const [i, row] of app.render().entries()) assert.equal(row.props.children, original[i].props.children);
});


test('the expansion arrow follows the description and points up when the group is expanded', () => {
  const app = setup();
  app.render();
  const collapsed = app.link().props.children;
  assert.equal(collapsed[0].props.children, 'Vendita');
  assert.equal(collapsed[1].props.className, 'receipt-description-arrow');
  assert.equal(collapsed[1].props.expanded, false);
  app.clickDescription(); app.render();
  const expanded = app.link().props.children;
  assert.equal(expanded[0].props.children, 'Vendita');
  assert.equal(expanded[1].props.expanded, true);
});
