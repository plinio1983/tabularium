import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {compile} from 'sass';
import postcss from 'postcss';
import {euro} from '../lib/money';

const require = createRequire(import.meta.url);
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
function render(receipt: any, onEdit = () => {}) {
  const exports: any = {};
  let stateIndex = 0;
  const source = ts.transpileModule(readFileSync(new URL('../components/CashRegisterReceiptDetailModal.tsx', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText;
  runInNewContext(source, {exports, document: {body: {}}, require: (name: string) => {
    if (name === 'next-intl') return testIntl;
    if (name === 'react') return {useState: (initial: unknown) => [stateIndex++ === 0 ? receipt : initial, () => {}], useId: () => 'receipt-detail', useRef: () => ({current: null}), useEffect() {}};
    if (name === 'react-dom') return {createPortal: (tree: unknown) => tree};
    if (name === './DetailActionsBar' || name === './DeleteActionButton') return {default: name};
    if (name === './ExportDataModal') return {};
    if (name.endsWith('CompanyTimeZoneProvider')) return {useCompanyTimeZone: () => 'Europe/Rome'};
    return require(name.startsWith('@/lib/') ? name.replace('@/', '../') : name);
  }});
  return nodes(exports.default({receiptId: 42, returnTo: '/incomes?mobileList=1', onClose() {}, onEdit}));
}
const sample = {id: 42, canManage: true, canConvert: true, description: 'Vendita al banco', amount: 32.5, creditDate: '2026-12-01T10:30:00Z', isFiscal: true, vatRate: 22, mixed: true,
  salesChannel: 'Negozio', paymentMethod: 'Contanti', bank: 'Cassa', category: 'Vendite',
  lines: [{amount: 10, isFiscal: true, vatRate: 22, description: 'Prodotto fiscale'}, {amount: 22.5, isFiscal: false, vatRate: 0}]};

test('receipt detail keeps its hero and presents mixed lines, included VAT and category consistently', () => {
  const content = render(sample);
  assert.equal(content.find(node => node.props.className === 'receipt-detail-amount').props.children, euro(32.5));
  assert.equal(content.find(node => node.props.className === 'receipt-detail-date').props.dateTime, sample.creditDate);
  const amounts = content.filter(node => node.props.className === 'receipt-detail-line-amount').map(node => node.props.children);
  assert.deepEqual(amounts, [euro(10), euro(22.5)]);
  assert.ok(content.some(node => node.props.className === 'receipt-detail-line-label' && node.props.children === 'Prodotto fiscale'));
  assert.ok(content.some(node => node.props.className === 'receipt-detail-line-label' && node.props.children === 'Importo non fiscale'));
  const tax = content.find(node => node.props.className === 'receipt-detail-tax-summary');
  assert.ok(nodes(tax).some(node => node.type === 'dd' && node.props.children === euro(1.8)));
  assert.equal(content.filter(node => node.props.className?.startsWith('receipt-detail-fact is-')).length, 4);
  assert.ok(content.some(node => node.type === 'button' && node.props.className === 'btn btn-lg btn-primary'));
});

test('non-fiscal receipts omit the included VAT summary and empty fields retain readable fallbacks', () => {
  const content = render({...sample, description: ' ', isFiscal: false, mixed: false, lines: [{amount: 32.5, isFiscal: false, vatRate: 0}]});
  assert.equal(content.some(node => node.props.className === 'receipt-detail-tax-summary'), false);
  assert.ok(content.some(node => node.props.children === 'Nessuna descrizione inserita'));
  const legacy = render({...sample, lines: undefined});
  assert.ok(legacy.some(node => node.props.className === 'receipt-detail-fact is-category'));
});

test('the mobile receipt detail fills the viewport while only its body scrolls', () => {
  const css = postcss.parse(compile(new URL('../app/globals.scss', import.meta.url).pathname).css);
  const values = (selector: string, mobileOnly = false) => {
    const result: Record<string, string> = {};
    css.walkRules(rule => {
      if (rule.selector !== selector) return;
      if (mobileOnly && !(rule.parent?.type === 'atrule' && (rule.parent as postcss.AtRule).params === '(max-width: 760px)')) return;
      rule.walkDecls(declaration => {result[declaration.prop] = declaration.value;});
    });
    return result;
  };
  const backdrop = values('.cash-register-receipt-detail-modal', true);
  const card = values('.cash-register-receipt-detail-modal .cash-register-receipt-detail-card', true);
  const body = values('.receipt-detail-body');
  assert.equal(backdrop.padding, '0');
  assert.equal(backdrop['align-items'], 'stretch');
  assert.equal(card.width, '100%');
  assert.equal(card.height, '100dvh');
  assert.equal(card['max-height'], '100dvh');
  assert.equal(card['border-radius'], '0');
  assert.equal(card.border, '0');
  assert.equal(card.margin, '0');
  assert.equal(body['min-height'], '0');
  assert.equal(body['overflow-y'], 'auto');
  assert.equal(body.flex, '1 1 auto');
});


test('receipt detail delegates editing without navigating or stacking another form', () => {
  let edits = 0;
  const content = render(sample, () => {edits++;});
  content.find(node => node.type === 'button' && node.props.className === 'btn btn-lg btn-primary').props.onClick();
  assert.equal(edits, 1);
  assert.equal(content.find(node => node.props.className === 'btn btn-lg btn-primary').props.href, undefined);
});

test('il menu opera sul singolo scontrino e rispetta permessi e convertibilità', () => {
  const menu = (receipt: typeof sample) => render(receipt).find(node => node.type === './DetailActionsBar');
  const actions = nodes(menu(sample).props.secondary);
  assert.equal(actions.find(node => node.type === 'a').props.href, '/incomes/cash-register?copyId=42&returnTo=%2Fincomes%3FmobileList%3D1');
  const remove = actions.find(node => node.type === './DeleteActionButton');
  assert.equal(remove.props.action, '/api/cash-register/receipts/42');
  assert.equal(remove.props.method, 'DELETE');
  assert.match(remove.props.confirmMessage, /#42/);
  assert.equal(actions.filter(node => node.type === 'button').length, 2);
  assert.equal(nodes(menu({...sample, canConvert: false}).props.secondary).filter(node => node.type === 'button').length, 1);
  assert.equal(menu({...sample, canManage: false}), undefined);
});
