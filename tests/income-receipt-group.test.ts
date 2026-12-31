import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {prepareIncomeList, incomeCashRegisterGroupKey, prepareMobileReceiptGroups} from '../lib/income-list';
const require = createRequire(import.meta.url);
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];

function setup() {
  const stored = new Map<string, string>();
  const listeners = new Set<Function>();
  const states = new Map<string, boolean>();
  const mounted = new Set<string>();
  let instance = '';
  const exports: any = {};
  const source = ts.transpileModule(readFileSync(new URL('../components/IncomeReceiptGroup.tsx', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText;
  runInNewContext(source, {exports, Event,
    sessionStorage: {getItem: (key: string) => stored.get(key), setItem: (key: string, value: string) => stored.set(key, value)},
    window: {addEventListener: (_: string, fn: Function) => listeners.add(fn), removeEventListener() {}, dispatchEvent: () => listeners.forEach(fn => fn())},
    require: (name: string) => name === 'next-intl' ? testIntl : name === 'react' ? {
      useRef: () => ({current: null}), useLayoutEffect: (fn: Function) => fn(),
      useState: () => {const key = instance; return [states.get(key) || false, (value: boolean) => states.set(key, value)];},
      useEffect: (fn: Function) => {if (!mounted.has(instance)) {mounted.add(instance); fn();}},
    } : name.startsWith('@/') ? require(name.replace('@/', '../')) : require(name),
  });
  const group = (key: string) => ({key, billingYear: 2026, billingMonth: 9, paymentMethodId: 1, paymentMethod: 'Contanti', salesChannelId: 1, salesChannel: 'Negozio', isFiscal: true, amount: 20, count: 2, latestCreditDate: new Date(), vatRates: [22]});
  return {
    stored,
    render(key: string, mobile = false, count = 2, description?: string) {
      instance = `${key}-${mobile}`;
      return nodes(exports.default({group: {...group(key), count}, receipts: [1, 2].slice(0, count).map(id => ({id, description, amount: 10, creditDate: '2026-09-10T12:00:00Z', isFiscal: true, vatLabel: '22%'})), mobile, timeZone: 'Europe/Rome', storageKey: 'origin'}));
    },
    remount(key: string, mobile = false) {mounted.delete(`${key}-${mobile}`); states.delete(`${key}-${mobile}`);},
  };
}

test('each group expands independently, keeps its compact header, and restores after returning', () => {
  const app = setup();
  const trigger = (rows: any[]) => rows.find(node => node.props.className === 'receipt-group-toggle') ?? rows.find(node => node.props['data-receipt-group']) ?? rows.find(node => node.props.role === 'button');
  const click = (node: any) => node.props.onClick({target: {closest: () => null}});
  app.render('a', true); app.render('b');
  assert.equal(trigger(app.render('a')).props['aria-expanded'], false);
  click(trigger(app.render('a')));
  const expanded = app.render('a');
  assert.equal(trigger(expanded).props['aria-expanded'], true);
  assert.equal(expanded.find(node => node.props['data-receipt-group'] === 'a').props.className, 'receipt-group-summary is-expanded');
  assert.ok(expanded.filter(node => node.props['data-receipt-member']).every(node => node.props.hidden === false));
  assert.equal(trigger(app.render('b')).props['aria-expanded'], false);
  assert.equal(trigger(app.render('a', true)).props['aria-expanded'], true);
  app.remount('a'); app.render('a');
  assert.equal(trigger(app.render('a')).props['aria-expanded'], true);
  click(trigger(app.render('a')));
  const collapsed = app.render('a');
  assert.equal(trigger(collapsed).props['aria-expanded'], false);
  assert.ok(collapsed.filter(node => node.props['data-receipt-member']).every(node => node.props.hidden === true));
  assert.equal(collapsed.filter(node => node.type === 'input' && node.props.name === 'ids').length, 2, 'collapsed members remain available for group selection');
});

test('individual receipt membership uses the same key as cumulative grouping, including mixed receipts', () => {
  const receipt = {incomeType: 'CASH_REGISTER', billingYear: 2026, billingMonth: 9, paymentMethodId: 1, paymentMethodRef: {name: 'Contanti'}, salesChannelId: 1, salesChannelRef: {name: 'Negozio'}, isFiscal: true, amount: 20, receiptFiscalAmount: 10, creditDate: new Date(), vatRate: 22};
  const records = [receipt, {...receipt, receiptFiscalAmount: 20}, {...receipt, isFiscal: false, receiptFiscalAmount: 0}];
  const groups = prepareIncomeList(records).cashRegisterGroups;
  assert.equal(groups.length, 3);
  for (const record of records) assert.ok(groups.some(group => group.key === incomeCashRegisterGroupKey(record)));
});


test('collapsed cumulatives retain the existing income list layout and members use the same structure', () => {
  const app = setup();
  const mobile = app.render('a', true);
  assert.ok(mobile.some(node => node.props.className === 'income-mobile-item mobile-record-item cash-register-aggregate-mobile-item receipt-group-summary'));
  const summary = mobile.find(node => node.props.className?.includes('cash-register-aggregate-mobile-item'));
  const summaryNodes = nodes(summary);
  assert.ok(summaryNodes.some(node => node.props.className === 'mobile-record-main'));
  assert.ok(summaryNodes.some(node => node.props.className === 'mobile-record-header'));
  assert.ok(summaryNodes.some(node => node.props.className === 'mobile-record-title-row income-mobile-status-row'));
  assert.ok(summaryNodes.some(node => node.props.className === 'list-payment-icon'));
  assert.ok(summaryNodes.some(node => node.props.className === 'ml-12 mobile-record-date text-pre'));
  assert.equal(summaryNodes.some(node => node.props.className === 'receipt-group-toggle'), false);
  const members = mobile.filter(node => node.props.className === 'income-mobile-item mobile-record-item receipt-member');
  assert.equal(members.length, 2);
  for (const member of members) {
    const content = nodes(member);
    assert.ok(content.some(node => node.props.className === 'mobile-record-select'));
    assert.ok(content.some(node => node.props.className === 'mobile-record-link income-mobile-link'));
    assert.ok(content.some(node => node.props.className === 'mobile-record-header'));
    assert.ok(content.some(node => node.props.className === 'mobile-record-title-row income-mobile-status-row'));
    assert.ok(content.some(node => node.props.className === 'right-side'));
  }

});

test('mobile cumulative shows Scontrini followed by its count badge and keeps the channel in the status row', () => {
  const app = setup();
  const group = app.render('placement', true);
  const heading = group.find(node => node.props.className === 'receipt-cumulative-heading');
  assert.ok(heading);
  assert.equal(heading.props.children[0].props.children, 'Scontrini');
  assert.equal(heading.props.children[1].props.className, 'receipt-count-with-arrow');
  assert.equal(nodes(heading).find(node => node.props.className === 'receipt-count-badge').props.children, 2);
  assert.equal(nodes(heading).find(node => node.props.className === 'receipt-expansion-indicator').props.expanded, false);
  assert.equal(nodes(heading).some(node => node.props.children === '🧾 Scontrini'), false);
  const status = group.find(node => node.props.className === 'mobile-record-title-row income-mobile-status-row');
  assert.equal(status.props.children[0].props.className, 'text-secondary strong mobile-record-category');
  assert.ok(status.props.children[0].props.children.includes('Negozio'));
});


test('mobile groups containing one receipt render the record directly without expansion controls', () => {
  const app = setup();
  const single = app.render('single', true, 1);
  assert.equal(single.some(node => node.props['data-receipt-group-ids'] !== undefined), false);
  assert.equal(single.some(node => node.props.className === 'receipt-group-toggle'), false);
  assert.equal(single.some(node => node.props.className === 'receipt-group-members'), false);
  const checkbox = single.filter(node => node.type === 'input');
  assert.equal(checkbox.length, 1);
  assert.equal(checkbox[0].props.name, 'ids');
  assert.equal(checkbox[0].props.form, 'cashRegisterReceiptBulkForm');
  assert.ok(single.some(node => node.props['aria-label'] === 'Apri dettaglio scontrino 1'));
  assert.equal(app.render('single', false, 1).some(node => node.props['data-receipt-group'] === 'single'), true, 'desktop retains its current behaviour');
});


test('the first standalone receipt always displays its specific or fallback description', () => {
  const app = setup();
  for (const [description, expected] of [['Vendita con descrizione specifica', 'Vendita con descrizione specifica'], ['', 'Scontrino #1'], ['   ', 'Scontrino #1']] as const) {
    const first = app.render('first', true, 1, description);
    const text = first.find(node => node.props.className?.split(' ').includes('receipt-mobile-description'));
    assert.ok(text);
    assert.equal(text.props.children, expected);
    assert.ok(first.some(node => node.props.className?.includes('receipt-mobile-description-container')));
  }
});


test('cumulative primary text shares the receipt description style and compact selection remains in the DOM', () => {
  const app = setup();
  const group = app.render('style', true);
  assert.ok(group.some(node => node.props.className?.split(' ').includes('receipt-primary-text')));
  const single = app.render('single-style', true, 1, 'Incasso da banco');
  assert.ok(single.some(node => node.props.className?.split(' ').includes('receipt-primary-text') && node.props.children === 'Incasso da banco'));
  const toggle = group.find(node => node.props.role === 'button');
  toggle.props.onClick();
  const expanded = app.render('style', true);
  const summary = expanded.find(node => node.props.className?.includes('receipt-group-summary'));
  const controls = nodes(summary);
  assert.equal(controls.find(node => node.props.className === 'mobile-record-select').props.hidden, true);
  assert.ok(controls.some(node => node.type === 'input' && node.props['data-receipt-group-ids'] === '1,2'));
});


test('mobile expansion arrows appear next to the group count and expanded descriptions collapse the group', () => {
  const app = setup();
  const collapsed = app.render('arrows', true, 2, 'Incasso da banco');
  const summary = collapsed.find(node => node.props.className?.includes('receipt-group-summary'));
  assert.ok(nodes(summary).some(node => node.props.className === 'receipt-expansion-indicator' && node.props.expanded === false));
  collapsed.find(node => node.props.role === 'button').props.onClick();
  const expanded = app.render('arrows', true, 2, 'Incasso da banco');
  const descriptions = expanded.filter(node => node.props.className === 'receipt-mobile-collapse-description');
  assert.equal(descriptions.length, 2);
  assert.ok(nodes(descriptions[0]).some(node => node.props.className === 'receipt-expansion-indicator' && node.props.expanded === true));
  assert.equal(descriptions[0].props.children[0], 'Scontrino #');
  assert.equal(descriptions[0].props['aria-label'], 'Chiudi 2 scontrini');
  assert.ok(expanded.some(node => node.props.className?.split(' ').includes('receipt-mobile-description') && node.props.children === 'Incasso da banco'));
  let stopped = false;
  descriptions[0].props.onClick({preventDefault() {}, stopPropagation() {stopped = true;}});
  assert.equal(stopped, true, 'collapsing from a description must not open the receipt detail');
  assert.equal(app.render('arrows', true).find(node => node.props.className?.includes('receipt-group-summary')).props.className.includes('is-expanded'), false);
  assert.equal(app.render('single-arrow', true, 1).some(node => node.props.className === 'receipt-expansion-indicator'), false);
});

test('receipt-only mobile view produces standalone rows with individual dates and preserves grouped view', () => {
  const base = {incomeType: 'CASH_REGISTER', billingYear: 2026, billingMonth: 10, paymentMethodId: 1, paymentMethodRef: {name: 'Contanti'}, salesChannelId: 1, salesChannelRef: {name: 'Negozio'}, isFiscal: true, amount: 10, vatRate: 22};
  const records = [{...base, id: 1, creditDate: new Date('2026-10-14T12:00:00Z')}, {...base, id: 2, amount: 20, creditDate: new Date('2026-10-15T12:00:00Z')}];
  const groups = prepareIncomeList(records).cashRegisterGroups;
  const receipts = records.map(record => ({id: record.id, groupKey: incomeCashRegisterGroupKey(record), amount: record.amount, creditDate: record.creditDate.toISOString()}));
  const rows = prepareMobileReceiptGroups(groups, receipts, true);
  assert.equal(rows.length, 2);
  assert.equal(new Set(rows.map(row => row.group.key)).size, 2);
  rows.forEach((row, index) => {
    assert.equal(row.members?.length, 1);
    assert.equal(row.group.count, 1);
    assert.equal(row.group.amount, receipts[index].amount);
    assert.equal(row.group.latestCreditDate?.toISOString(), receipts[index].creditDate);
  });
  assert.equal(prepareMobileReceiptGroups(groups, receipts, false).length, 1);
  assert.equal(groups[0].count, 2);
});
