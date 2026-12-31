import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import * as companyTime from '../lib/company-time';
import * as currency from '../lib/currency-input';
import {eligibleInvoiceSelection} from '../lib/expense-invoice-action';

const require = createRequire(import.meta.url);
const compile = (name: string) => ts.transpileModule(readFileSync(new URL(`../components/${name}.tsx`, import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
}).outputText;
function nodes(tree: any): any[] {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(typeof tree.type === 'function' ? tree.type(tree.props) : tree.props?.children)];
}
class CustomEventMock {constructor(public type: string, public options: any) {} get detail() {return this.options.detail;}}

function selectionAction(mobile: boolean, selected: string[], kind = 'expenses') {
  const listeners: Record<string, any> = {}, events: any[] = [];
  class ElementMock {}
  class FormMock extends ElementMock {id = kind === 'expenses' ? 'expenseBulkForm' : 'incomeBulkForm'; dataset = {bulkSubject: kind === 'expenses' ? 'spese' : 'incassi'}; classList = {contains: () => true};}
  class ButtonMock extends ElementMock {name = 'bulkAction'; value = 'invoice_emitted'; dataset = {}; textContent = 'Fattura emessa'; getAttribute(name: string) {return name === 'data-invoice-eligible-ids' ? '1,2' : null;}}
  const exports: any = {};
  runInNewContext(compile('BulkSelectionController'), {exports, AbortController, HTMLElement: ElementMock, HTMLButtonElement: ButtonMock, HTMLInputElement: class {}, HTMLFormElement: FormMock,
    CustomEvent: CustomEventMock, document: {querySelectorAll: (selector: string) => selector.includes(':checked') ? selected.map(value => ({value})) : [], addEventListener: (name: string, callback: any) => listeners[name] = callback, dispatchEvent: (event: any) => events.push(event)},
    window: {matchMedia: () => ({matches: mobile}), addEventListener() {}, requestAnimationFrame() {return 1;}},
    require: (name: string) => {
      if (name === 'next-intl') return testIntl;
      if (name === 'next-intl/server') return testServerIntl;
      if (name === 'react') return {useLayoutEffect: (effect: any) => effect()};
      if (name === 'next/navigation') return {useSearchParams: () => new URLSearchParams()};
      if (name === '@/lib/expense-invoice-action') return {eligibleInvoiceSelection};
      if (name === './bulk-confirmation-dialog') return {confirmBulkOperation: async () => false, snapshotBulkSubmission() {throw Error('must not submit');}};
      return require(name);
    }});
  exports.default();
  let prevented = false;
  listeners.submit({target: new FormMock(), submitter: new ButtonMock(), stopImmediatePropagation() {}, preventDefault() {prevented = true;}});
  return {events, prevented};
}

test('mobile single invoice action opens accounting without submitting the old quick update', () => {
  for (const kind of ['expenses', 'incomes']) {
    const result = selectionAction(true, ['1'], kind);
    assert.equal(result.prevented, true);
    assert.equal(result.events[0].type, 'invoice-accounting-request');
    assert.equal(result.events[0].detail.kind, kind);
    assert.equal(result.events[0].detail.id, 1);
  }
});
test('desktop single invoice action also opens accounting instead of the old immediate update', () => {
  for (const kind of ['expenses', 'incomes']) {
    const result = selectionAction(false, ['1'], kind);
    assert.equal(result.prevented, true);
    assert.equal(result.events[0].type, 'invoice-accounting-request');
    assert.equal(result.events[0].detail.kind, kind);
  }
});
test('multiple selection opens accounting preset and keeps only eligible records', () => {
  const result = selectionAction(false, ['1', '2', '3']);
  assert.equal(result.prevented, true);
  assert.equal(result.events[0].type, 'bulk-edit-request');
  assert.equal(result.events[0].detail.initialStep, 'accounting');
  assert.equal(result.events[0].detail.invoiceEmitted, true);
  assert.deepEqual([...result.events[0].detail.ids], ['1', '2']);
});

for (const [component, kind, scope] of [
  ['ExpenseEditModalController', 'expenses', 'expenseBulkForm'],
  ['ExpenseDetailEditModalController', 'expenses', undefined],
  ['IncomeEditModalController', 'incomes', 'incomeBulkForm'],
] as const) {
  test(`${component} opens the existing form at accounting with a restricted save action`, async () => {
    const listeners: Record<string, any> = {}, state: any[] = []; let index = 0;
    const exports: any = {};
    runInNewContext(compile(component), {exports, document: {addEventListener: (name: string, callback: any) => listeners[name] = callback}, fetch: async () => ({ok: true, json: async () => ({expense: {id: 1, expenseType: 'STANDARD'}, income: {id: 1, incomeType: 'STANDARD', amount: '10', credits: []}})}), require: (name: string) => {
   if (name === 'next-intl') return testIntl;
   if (name === 'next-intl/server') return testServerIntl;
      if (name === 'react') return {useState(initial: any) {const i = index++; if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial; return [state[i], (value: any) => state[i] = value];}, useEffect: (effect: any) => effect()};
      if (name === 'next/navigation') return {useRouter: () => ({refresh() {}})};
      if (name === 'react/jsx-runtime') return require(name);
      return {__esModule: true, default: name};
    }});
    const render = () => {index = 0; return exports.default({formId: scope, returnTo: '/return', listHref: '/return', categories: [], banks: [], paymentMethods: [], suppliers: [], employees: [{id: 1}], salesChannels: [], customers: []});};
    render();
    listeners['invoice-accounting-request']({detail: {kind, id: 1, formId: scope}});
    await new Promise(resolve => setImmediate(resolve));
    const form = nodes(render()).find(node => node.type === `@/components/${kind === 'expenses' ? 'ExpenseForm' : 'IncomeForm'}`);
    assert.ok(form);
    assert.equal(form.props.initialMobileStep, 5);
    assert.equal(form.props.accountingOnly, true);
    assert.equal((form.props.initialExpense ?? form.props.initialIncome).invoiceStatus, kind === 'expenses' ? 'RICEVUTA' : 'EMESSA');
    assert.equal(form.props.submitLabel, 'Salva');
    assert.ok(form.props.action.startsWith(`/api/${kind}/bulk?`));
    if (component !== 'ExpenseEditModalController') {
      let prevented = false;
      const prefix = kind === 'expenses' ? 'expense' : 'income';
      const trigger = {dataset: {[`${prefix}AccountingId`]: '1'}};
      listeners.click({target: {closest: (selector: string) => selector === `[data-${prefix}-accounting-id]` ? trigger : null},
        preventDefault() {prevented = true;}, stopPropagation() {}, stopImmediatePropagation() {}});
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(prevented, true);
      assert.equal(nodes(render()).find(node => node.type === `@/components/${kind === 'expenses' ? 'ExpenseForm' : 'IncomeForm'}`).props.accountingOnly, true);
    }
  });
}

test('bulk modal invoice preset activates only invoice status and prefills Emessa', () => {
  for (const subject of ['spese', 'incassi']) {
    const listeners: Record<string, any> = {}, state: any[] = []; let index = 0;
    const exports: any = {};
    runInNewContext(compile('BulkEditFieldsModal'), {exports, document: {body: {}, addEventListener: (name: string, callback: any) => listeners[name] = callback}, require: (name: string) => {
   if (name === 'next-intl') return testIntl;
   if (name === 'next-intl/server') return testServerIntl;
      if (name === 'react') return {useState(initial: any) {const i = index++; if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial; return [state[i], (value: any) => state[i] = value];}, useRef: () => ({current: null}), useEffect: (effect: any) => effect()};
      if (name === 'react-dom') return {createPortal: (tree: any) => tree};
      if (name.endsWith('CompanyTimeZoneProvider')) return {useCompanyTimeZone: () => 'Europe/Rome'};
      if (name.endsWith('company-time')) return companyTime;
      if (name.endsWith('currency-input')) return currency;
      if (name.endsWith('FormControls')) return {FormField: 'FormField', MonthField: 'MonthField'};
      if (name.endsWith('InvoiceControls')) return {InvoiceStatusButtons: 'StatusButtons', InvoiceTypeSwitch: 'TypeSwitch'};
      if (name === 'react/jsx-runtime') return require(name);
      return {default: name};
    }});
    const render = () => {index = 0; return exports.default({formId: 'bulk', subject, action: '/bulk'});};
    render();
    listeners['bulk-edit-request']({detail: {formId: 'bulk', ids: ['1','2'], initialStep: 'accounting', invoiceEmitted: true}});
    const all = nodes(render());
    assert.equal(all.find(node => node.props?.name === 'bulkAction').props.value, 'change_accounting');
    const enabled = all.filter(node => node.type === 'input' && node.props.checked).map(node => node.props.name);
    assert.deepEqual(enabled, ['updateInvoiceStatus']);
    assert.equal(all.find(node => node.type === 'StatusButtons').props.partialDisabled, subject === 'spese');
    assert.equal(all.find(node => node.type === 'StatusButtons').props.value, subject === 'spese' ? 'RICEVUTA' : 'EMESSA');
    assert.equal(all.some(node => node.type === 'SelectField' && node.props.name === 'invoiceStatus'), false);
    if (subject === 'spese') {
      all.find(node => node.type === 'input' && node.props.name === 'updateElectronicInvoice').props.onChange({currentTarget: {checked: true}});
      nodes(render()).find(node => node.type === 'TypeSwitch').props.onChange('none');
      const none = nodes(render());
      assert.equal(none.find(node => node.type === 'TypeSwitch').props.value, 'none');
      assert.equal(none.find(node => node.props?.name === 'electronicInvoice').props.value, 'false');
      assert.equal(none.find(node => node.props?.name === 'invoiceStatus').props.value, 'NON_PREVISTA');
      assert.equal(none.find(node => node.type === 'input' && node.props.name === 'updateInvoiceStatus').props.checked, true);
      none.find(node => node.type === 'TypeSwitch').props.onChange('pdf');
      assert.equal(nodes(render()).find(node => node.type === 'TypeSwitch').props.value, 'pdf');
      assert.equal(nodes(render()).find(node => node.props?.name === 'invoiceStatus').props.value, 'IN_ATTESA');
    }

  }
});

for (const kind of ['Expense', 'Income']) {
  test(`${kind} accounting mode submits from step five and shows Save/Cancel without touching other groups`, async () => {
    const exports: any = {}, state: any[] = []; let index = 0;
    runInNewContext(compile(`${kind}Form`), {exports, window: {matchMedia: () => ({matches: true}), requestAnimationFrame() {}}, require: (name: string) => {
   if (name === 'next-intl') return testIntl;
   if (name === 'next-intl/server') return testServerIntl;
      if (name === 'react') return {
        useState(initial: any) {const i = index++; if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial; return [state[i], (value: any) => state[i] = value];},
        useSyncExternalStore: (_subscribe: unknown, snapshot: () => boolean) => snapshot(),
        useRef: (initial: any) => ({current: initial}), useEffect() {}, useMemo: (fn: any) => fn(), useCallback: (fn: any) => fn,
      };
      if (name.endsWith('CompanyTimeZoneProvider')) return {useCompanyTimeZone: () => 'Europe/Rome'};
      if (name.startsWith('@/lib/')) return require(`../${name.slice(2)}`);
      if (name === 'react/jsx-runtime') return require(name);
      return {__esModule: true, default: name};
    }});
    index = 0;
    const initial = {id: 1, amount: '100', receivedDate: '2026-12-01', orderDate: '2026-12-01', month: 12, year: 2026,
      billingMonth: 12, billingYear: 2026, payments: [], credits: [], isDeclared: true, isFiscal: true, hasElectronicInvoice: true, invoiceStatus: kind === 'Expense' ? 'IN_ATTESA' : 'NON_INVIATA'};
    const tree = exports.default({categories: [], banks: [], paymentMethods: [], suppliers: [], salesChannels: [], customers: [],
      [kind === 'Expense' ? 'initialExpense' : 'initialIncome']: initial, accountingOnly: true, initialMobileStep: 5, submitLabel: 'Salva', onCancel() {}});
    // Do not execute nested components with their own hooks in this form harness.
    const rawNodes = (node: any): any[] => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(rawNodes) : [node, ...rawNodes(node.props?.children)];
    const all = rawNodes(tree);
    assert.equal(tree.props.noValidate, true);
    assert.ok(tree.props.className.includes('accounting-only'));
    const actions = all.find(node => node.type === '@/components/MobileFormStickyActions');
    assert.equal(actions.props.currentStep, 1);
    assert.equal(actions.props.submitStep, 1);
    assert.equal(actions.props.submitLabel, 'Salva');
    assert.equal(typeof actions.props.onCancel, 'function');
    for (const name of ['updateInvoiceStatus', 'updateBillingPeriod']) assert.equal(all.find(node => node.props?.name === name).props.value, 'true');
    assert.equal(all.find(node => node.props?.name === 'bulkAction').props.value, 'change_accounting');
    assert.equal(all.some(node => node.props?.name === 'updateFiscal' || node.props?.name === 'updateVatRate'), false);
    let prevented = false;
    await tree.props.onSubmit({preventDefault() {prevented = true;}, get defaultPrevented() {return prevented;}, currentTarget: {}});
    assert.equal(prevented, false);
  });
}
