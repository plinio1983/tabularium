import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);

function setup(receiptsOnly = false, rows: 'both' | 'orders' | 'receipts' | 'empty' = 'both') {
  const incomeForm = {id: 'incomeBulkForm', hidden: false};
  const receiptForm = {id: 'cashRegisterReceiptBulkForm', hidden: true};
  class Input {
    checked = false; disabled = false; indeterminate = false;
    dataset: Record<string, string> = {};
    classList = {contains: (name: string) => name === 'bulk-select-all' && Boolean(this.dataset.bulkTarget)};
    constructor(public value = '', public form: typeof incomeForm | null = null) {}
    setAttribute() {}
    matches(selector: string) {return selector === 'input[name="ids"]' && Boolean(this.form);}
  }
  const incomes = [new Input('10', incomeForm), new Input('10', incomeForm), new Input('11', incomeForm)];
  const receipts = [new Input('20', receiptForm), new Input('21', receiptForm), new Input('20', receiptForm), new Input('21', receiptForm)];
  if (rows === 'receipts' || rows === 'empty') incomes.length = 0;
  if (rows === 'orders' || rows === 'empty') receipts.length = 0;
  const header = new Input();
  header.dataset.incomeListHeader = 'true';
  header.dataset.bulkTarget = incomeForm.id;
  const group = new Input(); group.dataset.receiptGroupIds = '20,21';
  const mirror = new Input(); mirror.dataset.receiptGroupIds = '20,21';
  const selectIncome = new Input(); selectIncome.dataset.bulkTarget = incomeForm.id;
  const selectReceipts = new Input(); selectReceipts.dataset.bulkTarget = receiptForm.id;
  const listeners = new Map<string, Function>();
  const exports: any = {};
  let view: any = null;
  const source = ts.transpileModule(readFileSync(new URL('../components/IncomeReceiptSelectionController.tsx', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText;
  runInNewContext(source, {exports, HTMLInputElement: Input, Event,
    document: {
      querySelectorAll: (selector: string) => selector.includes('input[name="ids"]') ? [...incomes, ...receipts] : selector === '[data-receipt-group-ids]' ? [group, mirror] : [selectIncome, selectReceipts, header],
      getElementById: (id: string) => id === incomeForm.id ? incomeForm : receiptForm,
      addEventListener: (name: string, fn: Function) => listeners.set(name, fn), removeEventListener() {}, dispatchEvent() {},
    },
    require: (name: string) => name === 'next-intl' ? testIntl : name === 'next-intl/server' ? testServerIntl : name === 'react' ? {useLayoutEffect: (fn: Function) => fn(), useState: () => [view, (next: any) => {view = next;}]} : name.startsWith('@/') ? {default: name} : require(name),
  });
  exports.default({returnTo: '/incomes?mobileList=1', receiptsOnly});
  return {header, incomes, receipts, group, mirror, incomeForm, receiptForm, selectIncome, selectReceipts,
    editMany(formId: string) {listeners.get("bulk-edit-request")!({detail: {formId}}); return exports.default({returnTo: "/incomes"});},
    openDetail(id: number) {listeners.get('income-receipts:detail')!({detail: id}); return exports.default({returnTo: '/incomes'});},
    render() {return exports.default({returnTo: '/incomes'});},
    change(input: Input, checked: boolean) {input.checked = checked; listeners.get('change')!({target: input});}};
}

test('group selection selects every member in both layouts and switches the action bar', () => {
  const app = setup();
  app.change(app.group, true);
  assert.ok(app.receipts.every(input => input.checked && !input.disabled));
  assert.ok(app.incomes.every(input => input.disabled && !input.checked));
  assert.equal(app.incomeForm.hidden, true);
  assert.equal(app.receiptForm.hidden, false);
  assert.equal(app.selectIncome.disabled, true);
  assert.equal(app.mirror.checked, true);
  app.change(app.group, false);
  assert.ok([...app.incomes, ...app.receipts].every(input => !input.checked && !input.disabled));
  assert.equal(app.incomeForm.hidden, false);
  assert.equal(app.receiptForm.hidden, true);
});

test('individual receipt selection mirrors across layouts and sets partial group state', () => {
  const app = setup();
  app.change(app.receipts[0], true);
  assert.equal(app.receipts[2].checked, true);
  assert.equal(app.receipts[1].checked, false);
  assert.equal(app.group.indeterminate, true);
  assert.equal(app.mirror.indeterminate, true);
  app.change(app.group, true);
  assert.equal(app.group.indeterminate, false);
  assert.ok(app.receipts.every(input => input.checked));
});

test('income selection locks receipts and groups until the last income is deselected', () => {
  const app = setup();
  app.change(app.incomes[0], true);
  assert.equal(app.incomes[1].checked, true);
  assert.ok(app.receipts.every(input => input.disabled));
  assert.equal(app.group.disabled, true);
  assert.equal(app.selectReceipts.disabled, true);
  assert.equal(app.incomeForm.hidden, false);
  app.change(app.incomes[2], true);
  app.change(app.incomes[0], false);
  assert.equal(app.group.disabled, true);
  app.change(app.incomes[2], false);
  assert.equal(app.group.disabled, false);
  assert.ok(app.receipts.every(input => !input.disabled));
});

test('select all receipts includes collapsed group members without selecting incomes', () => {
  const app = setup();
  app.change(app.receipts[0], true);
  app.change(app.selectReceipts, true);
  assert.ok(app.receipts.every(input => input.checked));
  assert.ok(app.incomes.every(input => !input.checked));
  assert.equal(app.group.checked, true);
});

test('repeated mobile selection changes keep one active bar and never mix record categories', () => {
  const app = setup();
  const controls = [...app.incomes, ...app.receipts, app.group, app.mirror, app.selectIncome, app.selectReceipts];
  for (let step = 0; step < 150; step++) {
    const enabled = controls.filter(input => !input.disabled);
    const control = enabled[(step * 7 + 3) % enabled.length];
    app.change(control, !control.checked);
    const incomeSelected = app.incomes.some(input => input.checked);
    const receiptsSelected = app.receipts.some(input => input.checked);
    assert.equal(incomeSelected && receiptsSelected, false);
    assert.notEqual(app.incomeForm.hidden, app.receiptForm.hidden);
    assert.equal(app.incomeForm.hidden, receiptsSelected);
    assert.equal(app.group.disabled, incomeSelected);
    assert.equal(app.mirror.checked, app.group.checked);
    assert.equal(app.mirror.indeterminate, app.group.indeterminate);
    assert.equal(app.incomes[0].checked, app.incomes[1].checked);
    assert.equal(app.receipts[0].checked, app.receipts[2].checked);
    assert.equal(app.receipts[1].checked, app.receipts[3].checked);
  }
});


test('editing replaces receipt detail with one modal and cancel closes it', () => {
  const app = setup();
  const detail = app.openDetail(20);
  assert.equal(detail.type, '@/components/CashRegisterReceiptDetailModal');
  detail.props.onEdit();
  const edit = app.render();
  assert.equal(edit.type, '@/components/CashRegisterReceiptEditModal');
  assert.equal(edit.props.receiptId, 20);
  edit.props.onClose();
  assert.equal(app.render(), null);
});


test('receipt-only view exposes receipt actions before selection and after deselection', () => {
  const app = setup(true);
  assert.equal(app.incomeForm.hidden, true);
  assert.equal(app.receiptForm.hidden, false);
  app.change(app.receipts[0], true);
  app.change(app.receipts[0], false);
  assert.equal(app.incomeForm.hidden, true);
  assert.equal(app.receiptForm.hidden, false);
});

test('the header follows a partial receipt selection, completes it and clears it', () => {
  const app = setup();
  app.change(app.receipts[0], true);
  assert.equal(app.header.dataset.bulkTarget, app.receiptForm.id);
  assert.equal(app.header.disabled, false);
  app.change(app.header, true);
  assert.ok(app.receipts.every(row => row.checked));
  assert.ok(app.incomes.every(row => !row.checked));
  app.change(app.header, false);
  assert.equal(app.header.dataset.bulkTarget, app.incomeForm.id);
  assert.ok(app.receipts.every(row => !row.checked));
});

test('the actual results determine select-all even without the receipts-only filter', () => {
  for (const kind of ['receipts', 'orders'] as const) {
    const app = setup(false, kind);
    const form = kind === 'receipts' ? app.receiptForm : app.incomeForm;
    assert.equal(form.hidden, false);
    assert.equal(app.header.dataset.bulkTarget, form.id);
    app.change(app.header, true);
    assert.ok([...app.incomes, ...app.receipts].every(row => row.checked));
    app.change(app.header, false);
    assert.equal(form.hidden, false);
  }
  const empty = setup(false, 'empty');
  assert.ok(empty.header.disabled && empty.selectIncome.disabled && empty.selectReceipts.disabled);
});

test('bulk editor snapshots distinct receipt ids and ignores single selections and other forms', () => {
  const app = setup();
  app.change(app.receipts[0], true);
  assert.equal(app.editMany(app.receiptForm.id), null);
  app.change(app.group, true);
  assert.equal(app.editMany(app.incomeForm.id), null);
  const editor = app.editMany(app.receiptForm.id);
  assert.equal(editor.type, '@/components/ReceiptBulkEditModal');
  app.change(app.group, false);
  assert.deepEqual(Array.from(editor.props.ids), [20, 21]);
});
