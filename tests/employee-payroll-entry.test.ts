import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function render(name: string, props: Record<string, unknown>) {
  const exports: any = {};
  const code = ts.transpileModule(readFileSync(new URL(`../components/${name}.tsx`, import.meta.url), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX}
  }).outputText;
  runInNewContext(code, {exports, require: (name: string) => {
    if (name === 'react') return {useState: (initial: any) => [typeof initial === 'function' ? initial() : initial, () => undefined], useEffect() {}, useId: () => 'payroll'};
    if (name === 'next/navigation') return {useRouter: () => ({refresh() {}})};
    if (name === 'react/jsx-runtime') return require(name);
    return {__esModule: true, default: name};
  }});
  return exports.default(props);
}
function nodes(tree: any): any[] {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
const options = {categories: [], banks: [], paymentMethods: [], suppliers: [], employees: [{id: 7, firstName: 'Mario', lastName: 'Rossi', status: 'ACTIVE'}]};

test('employee payroll creation bypasses type choice and starts its form at step one', () => {
  const panel = render('NewExpensePanel', {...options, initialOpen: true, showToolbar: false, skipTypeStep: true, initialExpense: {expenseType: 'PAYROLL', employeeId: 7}});
  const switcher = nodes(panel).find(node => node.type === '@/components/ExpenseCreationSwitcher');
  assert.equal(switcher.props.skipTypeStep, true);
  const tree = render('ExpenseCreationSwitcher', switcher.props);
  assert.ok(nodes(tree).find(node => node.props?.className === 'expense-creation-stage is-confirmed'));
  const form = nodes(tree).find(node => node.type === '@/components/ExpenseForm');
  assert.equal(form.props.initialExpense.expenseType, 'PAYROLL');
  assert.equal(form.props.initialExpense.employeeId, 7);
  assert.equal(form.props.hideMobileActions, false);
  assert.equal(form.props.mobileStepOffset, 0);
  assert.equal(form.props.onBackToType, undefined);
  assert.equal(form.props.hideTypeChoice, true);
  assert.equal(nodes(tree).some(node => node.type === './ExpenseTypeStep'), false);
});

test('normal expense creation retains its type choice and original step numbering', () => {
  const tree = render('ExpenseCreationSwitcher', {...options, expenseAction: '/api/expenses', recurringAction: '/api/recurring-expenses'});
  const form = nodes(tree).find(node => node.type === '@/components/ExpenseForm');
  assert.equal(form.props.hideMobileActions, true);
  assert.equal(form.props.mobileStepOffset, 1);
  assert.equal(typeof form.props.onBackToType, 'function');
});


test('supplier creation starts with a single expense and prefilled supplier without type choice', () => {
  const panel = render('NewExpensePanel', {...options, initialOpen: true, showToolbar: false, skipTypeStep: true, initialExpense: {expenseType: 'STANDARD', supplierId: 12, merchant: 'Fornitore Alfa'}});
  const switcher = nodes(panel).find(node => node.type === '@/components/ExpenseCreationSwitcher');
  const tree = render('ExpenseCreationSwitcher', switcher.props);
  const form = nodes(tree).find(node => node.type === '@/components/ExpenseForm');
  assert.equal(form.props.initialExpense.expenseType, 'STANDARD');
  assert.equal(form.props.initialExpense.supplierId, 12);
  assert.equal(form.props.mobileStepOffset, 0);
  assert.equal(form.props.hideTypeChoice, true);
  assert.ok(form.props.recurrenceControl);
});
