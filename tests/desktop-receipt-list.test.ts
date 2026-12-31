import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
function render(individualReceipts: boolean) {
  const exports: any = {};
  runInNewContext(ts.transpileModule(readFileSync(new URL('../components/IncomesList.tsx', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX}}).outputText, {exports, URLSearchParams, require: (name: string) => {
    if (name === 'next-intl') return testIntl;
    if (name.startsWith('@/components/')) return {__esModule: true, default: name, DesktopReceiptDescription: 'disclosure'};
    if (name === 'next/link') return {default: 'a'};
    return require(name.startsWith('@/lib/') ? name.replace('@/', '../') : name);
  }});
  const group = {key: 'group', billingYear: 2026, billingMonth: 10, paymentMethodId: 1, paymentMethod: 'Contanti', salesChannelId: 2, salesChannel: 'Banco', isFiscal: true, count: 2, amount: 25, latestCreditDate: new Date('2026-10-15'), vatRates: [22]};
  const receipts = [14, 15].map(id => ({id, groupKey: 'group', recurringIncomeId: null, description: `Scontrino ${id}`, amount: id === 14 ? 10 : 15, creditDate: `2026-10-${id}T12:00:00Z`, isFiscal: true, mixed: false, vatLabel: '22%', salesChannel: 'Banco', paymentMethod: 'Contanti', paymentMethodIcon: null}));
  return nodes(exports.default({incomes: [], cashRegisterGroups: [group], receipts, individualReceipts, returnTo: '/incomes', banks: [], paymentMethods: [], salesChannels: [], customers: []}));
}
test('desktop receipt-only view exposes each receipt directly with selection and detail hooks', () => {
  const content = render(true);
  const rows = content.filter(node => node.type === 'tr' && node.props['data-income-receipt-id']);
  assert.deepEqual(rows.map(row => row.props['data-income-receipt-id']), [14, 15]);
  assert.equal(content.some(node => node.type === '@/components/DesktopReceiptGroup'), false);
  assert.equal(content.find(node => node.type === '@/components/IncomeReceiptSelectionController').props.receiptsOnly, true);
  for (const row of rows) {
    assert.equal(row.props['aria-haspopup'], 'dialog');
    const cells = nodes(row);
    const checkbox = cells.find(node => node.type === 'input');
    assert.equal(checkbox.props.form, 'cashRegisterReceiptBulkForm');
    assert.equal(checkbox.props.value, row.props['data-income-receipt-id']);
    assert.equal(cells.some(node => node.type === 'disclosure'), false);
    assert.equal(cells.find(node => node.type === 'td').props.className, 'cell-option');
  }
  const selectAll = content.find(node => node.type === 'th').props.children;
  assert.equal(selectAll.props['data-bulk-target'], 'cashRegisterReceiptBulkForm');
});
test('desktop mixed income list keeps the original cumulative presentation', () => {
  const content = render(false);
  const group = content.find(node => node.type === '@/components/DesktopReceiptGroup');
  assert.ok(group);
  assert.equal(group.props.children.length, 2);
  assert.equal(content.find(node => node.type === '@/components/IncomeReceiptSelectionController').props.receiptsOnly, false);
});
