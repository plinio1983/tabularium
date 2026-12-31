import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
const exports: any = {};
const source = ts.transpileModule(readFileSync(new URL('../components/IncomesList.tsx', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText;
runInNewContext(source, {exports, URLSearchParams, require: (name: string) => {
    if (name === 'next-intl') return testIntl;
  if (name.startsWith('@/components/')) return {default: 'stub', DesktopReceiptDescription: 'description-link'};
  if (name === 'next/link') return {default: 'a'};
  return require(name.startsWith('@/lib/') ? name.replace('@/', '../') : name);
}});

test('each desktop income cell retains the same semantic class as its column header', () => {
  const date = new Date('2026-12-01T12:00:00Z');
  const income = {id: 1, incomeType: 'STANDARD', amount: 100, vatRate: 22, isFiscal: true, isCredited: true,
    billingYear: 2026, billingMonth: 12, orderDate: date, creditDate: date, description: 'Vendita', invoiceStatus: 'EMESSA',
    salesChannelRef: {code: 'SHOP', name: 'Negozio'}, paymentMethodRef: {name: 'Contanti'}, creditBank: {name: 'Cassa'}, customer: {id: 2, businessName: 'Cliente'}, credits: []};
  const group = {key: 'group', billingYear: 2026, billingMonth: 12, paymentMethodId: 1, paymentMethod: 'Contanti', salesChannelId: 1, salesChannel: 'Negozio', isFiscal: true, amount: 20, count: 2, latestCreditDate: date, vatRates: [22]};
  const receipts = [1, 2].map(id => ({id, description: 'Incasso da banco', groupKey: 'group', amount: 10, creditDate: date.toISOString(), isFiscal: true, mixed: false, vatLabel: '22%', salesChannel: 'Negozio', paymentMethod: 'Contanti', paymentMethodIcon: null}));
  for (const hideCustomer of [false, true]) for (const receiptData of [undefined, receipts, receipts.slice(0, 1)]) {
    const tree = exports.default({incomes: [income], cashRegisterGroups: [group], returnTo: encodeURIComponent('/incomes'), banks: [], paymentMethods: [], salesChannels: [], customers: [], hideCustomer, receipts: receiptData});
    const table = nodes(tree).find(node => node.type === 'table');
    const columnClasses = nodes(table).filter(node => node.type === 'th').map(node => node.props.className);
    const rows = nodes(table).filter(node => node.type === 'tr' && (node.props['data-sort-row'] || node.props['data-income-receipt-id']));
    const groupComponent = nodes(table).find(node => node.props.summary);
    if (groupComponent) rows.push(groupComponent.props.summary);
    assert.equal(rows.length, receiptData?.length === 2 ? 4 : 2);
    if (receiptData?.length === 1) {
      assert.equal(groupComponent, undefined);
      const single = rows.find(row => row.props['data-income-receipt-id']);
      assert.equal(single.props['data-sort-row'], true);
      assert.equal(nodes(single).find(node => node.props.className === 'cell-description').props.children, 'Incasso da banco');
      assert.equal(nodes(single).some(node => node.type === 'description-link'), false);
    }
    for (const row of rows) {
      const cellClasses = nodes(row).filter(node => node.type === 'td').map(node => node.props.className);
      assert.deepEqual(cellClasses, columnClasses);
    }
  }
});
