import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const source = ts.transpileModule(readFileSync(new URL('../components/YearNavigation.tsx', import.meta.url), 'utf8'), {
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
    if (name === './AccountingYear') return {useAccountingYear: () => ({navigate() {}})};
    if (name === 'next-intl') return testIntl;
    if (name === 'react') return {useRef: () => ({current: menu}), useEffect: (fn: Function) => fn(), useLayoutEffect() {}, useState: () => [false, () => {}]};
    if (name === 'next/link') return {default: 'Link'};
    return require(name);
  }});
  return {render: (years: number[], year = 2026, currentYear?: number) => nodes(exports.default({year, currentYear, options: years.map(year => ({year, href: currentYear ? `/?annualYear=${year}` : `/months/${year}/1?period=year&mode=fiscal`}))})), listeners, menu, Node, focused: () => focused};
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

test('year dropdown uses the shared outside-click guard', () => {
  const app = setup();
  const tree = app.render([2026, 2025, 2024, 2023]);
  assert.equal(tree.find(node => node.type === 'details').props['data-dismiss-menu'], true);
});

test('dashboard keeps calendar gaps and shows a historical selection on the trigger', () => {
  const app = setup();
  const tree = app.render([2026, 2024, 2021], 2021, 2026);
  const buttons = nodes(tree.find(node => node.props.className === 'report-mobile-year-buttons')).filter(node => node.type === 'Link');
  assert.deepEqual(buttons.map(node => node.props.children), [2026, 2024]);
  assert.match(buttons[1].props.className, /report-mobile-year-third/);
  const menu = tree.find(node => node.type === 'details');
  assert.doesNotMatch(menu.props.className, /narrow-only/);
  const items = nodes(menu).filter(node => node.type === 'Link');
  assert.deepEqual(items.map(node => node.props.children), [2024, 2021]);
  assert.equal(items[1].props.href, '/?annualYear=2021');
  assert.equal(items[1].props['aria-current'], 'page');
  assert.equal(tree.find(node => node.props.className === 'selected-year').props.children, 2021);
  let prevented = false;
  items[1].props.onNavigate({preventDefault: () => {prevented = true;}});
  assert.equal(prevented, true);
});

test('dashboard shows overflow only when a year falls outside the visible calendar slots', () => {
  const app = setup();
  const menu = (years: number[]) => app.render(years, 2026, 2026).find(node => node.type === 'details');
  assert.equal(menu([2026]), undefined);
  assert.equal(menu([2026, 2025]), undefined);
  assert.match(menu([2026, 2024]).props.className, /narrow-only/);
  assert.match(menu([2026, 2025, 2024]).props.className, /narrow-only/);
  assert.doesNotMatch(menu([2026, 2023]).props.className, /narrow-only/);
  const tree = app.render([2026, 2025, 2024, 2023], 2024, 2026);
  assert.match(tree.find(node => node.type === 'summary').props.className, /is-active-narrow/);
});

test('il menu del Report mostra l’anno selezionato anche quando il pulsante è nascosto', () => {
  const app = setup();
  for (const year of [2025, 2024]) {
    const tree = app.render([2027, 2026, 2025, 2024], year);
    const trigger = tree.find(node => node.type === 'summary');
    assert.equal(nodes(trigger).find(node => node.props.className === 'selected-year').props.children, year);
    assert.ok(trigger.props.className.endsWith(year === 2025 ? 'is-active-narrow' : 'is-active'));
  }
});
