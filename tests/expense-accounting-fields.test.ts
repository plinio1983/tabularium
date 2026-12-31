import {testIntl, testServerIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const exports: any = {};
const code = ts.transpileModule(readFileSync(new URL('../components/ExpenseAccountingFields.tsx', import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX}
}).outputText;
const controls: any = {};
const controlsCode = ts.transpileModule(readFileSync(new URL('../components/InvoiceControls.tsx', import.meta.url), 'utf8'), {
  compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX}
}).outputText;
runInNewContext(controlsCode, {exports: controls, require: (id: string) => id === 'next-intl' ? testIntl : require(id)});
runInNewContext(code, {exports, require: (name: string) => {
   if (name === 'next-intl') return testIntl;
   if (name === 'next-intl/server') return testServerIntl;
  if (name === '@/components/FormControls') return {FormField: 'FormField', MonthField: 'MonthField'};
  if (name === '@/components/InvoiceControls') return controls;
  return require(name);
}});
function nodes(tree: any): any[] {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(typeof tree.type === "function" ? tree.type(tree.props) : tree.props?.children)];
}
function setup(overrides: Record<string, unknown> = {}) {
  let props = {isFiscal: true, hasElectronicInvoice: true, invoiceStatus: 'PARZIALE', billingPeriod: '2026-12', disabled: false, ...overrides};
  const changes: any[] = [];
  const render = () => exports.default({...props, onInvoiceChange: (electronic: boolean, status: string) => {
    changes.push({electronic, status}); props = {...props, hasElectronicInvoice: electronic, invoiceStatus: status};
  }, onBillingPeriodChange() {}});
  return {changes, render, click(label: string) {nodes(render()).find(node => node.type === 'button' && node.props.children === label).props.onClick();}};
}

test('invoice type uses existing fields, retains status for PDF/electronic, resets expected invoice from none', () => {
  const app = setup();
  app.click('Elettronica'); assert.equal(app.changes.length, 0);
  app.click('PDF'); assert.deepEqual(app.changes.at(-1), {electronic: false, status: 'PARZIALE'});
  app.click('Non prevista'); assert.deepEqual(app.changes.at(-1), {electronic: false, status: 'NON_PREVISTA'});
  const none = nodes(app.render());
  assert.ok(none.filter(node => node.type === 'button' && ['In attesa', 'Fatturato parzialmente', 'Emessa'].includes(node.props.children)).every(node => node.props.disabled));
  assert.equal(none.find(node => node.props?.name === 'invoiceStatus').props.value, 'NON_PREVISTA');
  app.click('PDF'); assert.deepEqual(app.changes.at(-1), {electronic: false, status: 'IN_ATTESA'});
  app.click('Elettronica'); assert.deepEqual(app.changes.at(-1), {electronic: true, status: 'IN_ATTESA'});
  app.click('Emessa'); assert.deepEqual(app.changes.at(-1), {electronic: true, status: 'RICEVUTA'});
  const all = nodes(app.render());
  assert.equal(all.find(node => node.props?.name === 'hasElectronicInvoice').props.value, 'true');
  assert.equal(all.find(node => node.props?.name === 'invoiceStatus').props.value, 'RICEVUTA');
  assert.equal(all.find(node => node.props?.name === 'billingPeriod').props.value, '2026-12');
  assert.equal(all.some(node => node.props?.name === 'isDeclared'), false);
});

test('non-fiscal and saving states cannot change invoice values', () => {
  for (const overrides of [{isFiscal: false}, {disabled: true}]) {
    const app = setup(overrides);
    for (const label of ['Elettronica', 'PDF', 'Non prevista', 'Emessa']) app.click(label);
    assert.deepEqual(app.changes, []);
    assert.ok(nodes(app.render()).filter(node => node.type === 'button').every(node => node.props.disabled));
  }
});

test('legacy sent invoices display Emessa without rewriting stored data on render', () => {
  const app = setup({invoiceStatus: 'INVIATA_SDI'});
  const all = nodes(app.render());
  assert.equal(all.find(node => node.type === 'button' && node.props.children === 'Emessa').props['aria-pressed'], true);
  assert.equal(all.find(node => node.props?.name === 'invoiceStatus').props.value, 'INVIATA_SDI');
  assert.deepEqual(app.changes, []);
});

test('offers only three invoice states with distinct context colors', () => {
  const all = nodes(setup().render());
  const states = all.filter(node => node.props?.['data-status']);
  assert.deepEqual(states.map(node => node.props['data-status']), ['IN_ATTESA', 'PARZIALE', 'RICEVUTA']);
  assert.equal(all.some(node => node.type === 'button' && node.props.children === 'Contestazione'), false);
});

test('income statuses reuse appearance while keeping income-specific persisted values', () => {
  const changes: string[] = [];
  const tree = controls.InvoiceStatusButtons({kind: 'income', value: 'NON_INVIATA', onChange: (value: string) => changes.push(value)});
  const buttons = nodes(tree).filter(node => node.type === 'button');
  assert.deepEqual(buttons.map(node => node.props['data-status']), ['IN_ATTESA', 'PARZIALE', 'RICEVUTA']);
  assert.equal(buttons[0].props['aria-pressed'], true);
  buttons[1].props.onClick(); buttons[2].props.onClick();
  assert.deepEqual(changes, ['PARZIALE', 'EMESSA']);
});

test('recurring invoice type does not offer a non-persistable third choice for fiscal records', () => {
  const changes: string[] = [];
  const tree = controls.InvoiceTypeSwitch({value: 'electronic', allowNone: false, onChange: (value: string) => changes.push(value)});
  const buttons = nodes(tree).filter(node => node.type === 'button');
  assert.deepEqual(buttons.map(node => node.props.children), ['Elettronica', 'PDF']);
  buttons[1].props.onClick(); assert.deepEqual(changes, ['pdf']);
  const none = controls.InvoiceTypeSwitch({value: 'none', allowNone: false, disabled: true, onChange: (value: string) => changes.push(value)});
  const noneButtons = nodes(none).filter(node => node.type === 'button');
  assert.equal(noneButtons[2].props['aria-pressed'], true);
  assert.ok(noneButtons.every(node => node.props.disabled));
});

test('la modifica multipla disabilita solo la fatturazione parziale delle spese', () => {
  const changes: string[] = [];
  const buttons = nodes(controls.InvoiceStatusButtons({value: 'IN_ATTESA', partialDisabled: true,
    onChange: (value: string) => changes.push(value)})).filter(node => node.type === 'button');
  assert.deepEqual(buttons.filter(button => button.props.disabled).map(button => button.props.children), ['Fatturato parzialmente']);
  buttons.forEach(button => button.props.onClick());
  assert.deepEqual(changes, ['RICEVUTA']);
});
