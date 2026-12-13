import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const source = ts.transpileModule(readFileSync(new URL('../components/ReportMobileYearNavigation.tsx', import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
}).outputText;
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
function setup() {
  const listeners = new Map<string, Function>();
  let focused = false;
  const menu = {open: true, contains: () => false, querySelector: () => ({focus() {focused = true;}})};
  class Node {}
  const exports: any = {};
  runInNewContext(source, {exports, Node, document: {addEventListener: (name: string, fn: Function) => listeners.set(name, fn), removeEventListener() {}}, require: (name: string) => {
    if (name === 'react') return {useRef: () => ({current: menu}), useEffect: (fn: Function) => fn(), useLayoutEffect() {}, useState: () => [false, () => {}]};
    if (name === 'next/link') return {default: 'Link'};
    return require(name);
  }});
  return {render: (years: number[], year = 2026) => nodes(exports.default({year, options: years.map(year => ({year, href: `/months/${year}/1?period=year&mode=fiscal`}))})), listeners, menu, Node, focused: () => focused};
}

test('year buttons and overflow preserve available years, selected year and report URLs', () => {
  const app = setup();
  const tree = app.render([2026, 2024, 2022, 2020, 2019], 2024);
  const group = tree.find(node => node.props.className === 'report-mobile-year-buttons');
  const visible = nodes(group).filter(node => node.type === 'Link');
  assert.deepEqual(visible.map(node => node.props.children), [2026, 2024, 2022]);
  assert.equal(visible[1].props['aria-current'], 'page');
  assert.equal(visible[1].props.href, '/months/2024/1?period=year&mode=fiscal');
  const menu = tree.find(node => node.props.className === 'detail-actions-menu-panel');
  assert.deepEqual(nodes(menu).filter(node => node.type === 'Link').map(node => node.props.children), [2022, 2020, 2019]);
  menu.props.onClick({target: {closest: () => ({})}});
  assert.equal(app.menu.open, false);
});

test('empty histories render nothing and up to two years do not show overflow', () => {
  const app = setup();
  assert.deepEqual(app.render([]), []);
  assert.equal(app.render([2026, 2023]).some(node => node.type === 'details'), false);
});

test('year dropdown closes outside and with Escape, returning focus to its trigger', () => {
  const app = setup(); app.render([2026, 2025, 2024, 2023]);
  app.listeners.get('pointerdown')!({target: new app.Node()});
  assert.equal(app.menu.open, false);
  app.menu.open = true;
  app.listeners.get('keydown')!({key: 'Escape'});
  assert.equal(app.menu.open, false);
  assert.equal(app.focused(), true);
});
