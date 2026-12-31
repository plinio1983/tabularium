import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const nodes = (tree: any): any[] => Array.isArray(tree) ? tree.flatMap(nodes) : tree?.props ? [tree, ...nodes(tree.props.children)] : [];
function setup(ok: boolean, mobile = true) {
  const state: any[] = []; let index = 0, saved = 0;
  const requests: any[] = [], busy: boolean[] = [];
  const exports: any = {};
  runInNewContext(ts.transpileModule(readFileSync(new URL('../components/CashRegisterReceiptEditModal.tsx', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}}).outputText, {
    exports, window: {matchMedia: () => ({matches: mobile})}, fetch: async (url: string, init: any) => {requests.push({url, ...init}); return {ok, json: async () => ({error: 'Errore di salvataggio'})};},
    require: (name: string) => {
      if (name === 'next-intl') return testIntl;
      if (name === 'react') return {useState: (initial: any) => {const key = index++; if (!(key in state)) state[key] = typeof initial === 'function' ? initial() : initial; return [state[key], (next: any) => {state[key] = typeof next === 'function' ? next(state[key]) : next;}];}, useRef: (initial: any) => {const key = index++; if (!(key in state)) state[key] = {current: initial}; return state[key];}, useEffect() {}};
      if (name.endsWith('CompanyTimeZoneProvider')) return {useCompanyTimeZone: () => 'Europe/Rome'};
      if (name.startsWith('@/components/')) return {default: name, FormField: 'field', DateField: 'date', SelectField: 'select', CurrencyInput: 'currency'};
      if (name.startsWith('@/lib/')) return require(name.replace('@/', '../'));
      if (name === 'next/navigation') return {};
      return require(name);
    },
  });
  const data = {receipt: {id: 42, creditDate: '2026-10-25T09:34:12Z', description: 'Banco', salesChannelId: 2, incomeCategoryId: 3, paymentMethodId: 4, bankId: 5, lines: [{amount: 12.2, isFiscal: true, vatRate: 22, description: 'Prodotto'}]}, methods: [{id: 4, name: 'Contanti', enabled: true, systemRole: 'CASH', defaultBankId: 5, bankRules: []}], banks: [{id: 5, name: 'Cassa'}], channels: [{id: 2, name: 'Banco'}]};
  function render() {index = 0; return exports.ReceiptEditForm({data, onCancel() {}, onSaved() {saved++;}, onBusy(value: boolean) {busy.push(value);}});}
  return {render, requests, busy, get saved() {return saved;}};
}
test('receipt form saves prefilled data through PATCH without a second confirmation modal', async () => {
  const app = setup(true), form = app.render();
  const payment = nodes(form).find(node => node.props.name === 'receiptMethod');
  assert.equal(payment.props.value, '4');
  await form.props.onSubmit({preventDefault() {}});
  assert.equal(app.requests[0].method, 'PATCH');
  assert.equal(app.requests[0].url, '/api/cash-register/receipts/42');
  assert.equal(JSON.parse(app.requests[0].body).lines[0].description, 'Prodotto');
  assert.deepEqual(app.busy, [true, false]);
  assert.equal(app.saved, 1);
});
test('failed receipt saves retain the form values and show the server error', async () => {
  const app = setup(false);
  await app.render().props.onSubmit({preventDefault() {}});
  const content = nodes(app.render());
  assert.equal(app.saved, 0);
  assert.ok(content.some(node => node.props.role === 'alert' && node.props.children === 'Errore di salvataggio'));
  assert.ok(content.some(node => node.type === 'currency' && node.props.value === '12,20'));
});

const event = () => ({preventDefault() {}});
const keypad = (form: any) => nodes(form).find(node => node.props.className?.startsWith('receipt-edit-keypad-wrap full'));
test('mobile amount editing and clearing open the keypad, desktop editing does not', () => {
  for (const mobile of [true, false]) {
    const app = setup(true, mobile);
    assert.equal(Boolean(keypad(app.render())), false);
    nodes(app.render()).find(node => node.type === 'currency').props.onClick();
    assert.equal(Boolean(keypad(app.render())), mobile);
    if (mobile) {
      nodes(app.render()).find(node => node.props['aria-label'] === 'Chiudi tastierino').props.onClick();
      finishClosing(app);
      assert.equal(Boolean(keypad(app.render())), false);
      nodes(app.render()).find(node => node.type === 'currency').props.onClear();
      assert.ok(keypad(app.render()));
    }
  }
});
test('adding and removing amounts preserves original data and never removes the last line', () => {
  const app = setup(true);
  nodes(app.render()).find(node => node.type === 'button' && String(node.props.children).includes('Aggiungi importo')).props.onClick();
  let content = nodes(app.render());
  assert.equal(content.filter(node => node.type === 'currency').length, 2);
  assert.equal(content.find(node => node.props.type === 'submit').props.disabled, true);
  const remove = content.filter(node => node.props['aria-label']?.startsWith('Rimuovi importo'));
  remove[1].props.onClick();
  content = nodes(app.render());
  assert.equal(content.find(node => node.type === 'currency').props.value, '12,20');
  assert.equal(content.find(node => node.props['aria-label'] === 'Rimuovi importo 1').props.disabled, true);
});
test('save prevents duplicate requests and disables every field and close action while pending', async () => {
  const app = setup(true), form = app.render();
  const first = form.props.onSubmit(event());
  const duplicate = form.props.onSubmit(event());
  const content = nodes(app.render());
  assert.equal(content.find(node => node.type === 'fieldset').props.disabled, true);
  assert.equal(content.find(node => node.props.type === 'submit').props.disabled, true);
  assert.equal(content.find(node => node.props.type === 'button' && String(node.props.children).includes('Annulla')).props.disabled, true);
  assert.equal(app.requests.length, 1);
  await Promise.all([first, duplicate]);
  assert.equal(app.saved, 1);
});
test('Escape closes an open keypad before it can close the receipt modal', () => {
  const app = setup(true);
  nodes(app.render()).find(node => node.type === 'currency').props.onClick();
  let prevented = false, stopped = false;
  app.render().props.onKeyDown({key: 'Escape', preventDefault() {prevented = true;}, stopPropagation() {stopped = true;}});
  assert.equal(prevented && stopped, true);
  finishClosing(app);
  assert.equal(Boolean(keypad(app.render())), false);
});

function finishClosing(app: ReturnType<typeof setup>) {
  const closing = keypad(app.render());
  assert.ok(closing.props.className.includes('is-closing'));
  const target = {};
  closing.props.onAnimationEnd({target, currentTarget: target, animationName: 'receipt-edit-keypad-exit'});
}
