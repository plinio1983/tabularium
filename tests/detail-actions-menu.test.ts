import {testIntl} from './intl';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {createElement, Fragment} from 'react';

const require = createRequire(import.meta.url);
function load(file: string, mocks: Record<string, unknown>, globals = {}) {
  const exports: any = {};
  const compiled = ts.transpileModule(readFileSync(new URL(`../components/${file}.tsx`, import.meta.url), 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
  }).outputText;
  runInNewContext(compiled, {exports, require: (name: string) => mocks[name] ?? (name === 'next-intl' ? testIntl : require(name)), ...globals});
  return exports.default;
}

test('il menu aderisce alla gestione condivisa del click esterno', () => {
  const Menu = load('DetailActionsMenu', {react: {useRef: () => ({current: null})}});
  assert.equal(Menu({children: null}).props['data-dismiss-menu'], true);
});

test('la scelta chiude il menu dopo gli handler, una voce disabilitata lo lascia aperto', () => {
  const menu = {open: true};
  const queued: Function[] = [];
  class Element {
    constructor(private disabled = false) {}
    closest() {return this;}
    matches() {return this.disabled;}
  }
  const Menu = load('DetailActionsMenu', {react: {useRef: () => ({current: menu}), useEffect() {}}}, {
    Element, window: {setTimeout: (callback: Function) => queued.push(callback)}
  });
  const tree = Menu({children: null});
  const click = tree.props.children[1].props.onClick;
  click({target: new Element(true)});
  assert.equal(queued.length, 0);
  click({target: new Element()});
  assert.equal(menu.open, true);
  queued[0]();
  assert.equal(menu.open, false);
});

test('il download da dettaglio usa solo il record aperto senza selezioni nella lista', () => {
  const changes: unknown[] = [];
  const Modal = load('BulkExpenseAttachmentsModal', {react: {
    useState: (initial: unknown) => [initial, (value: unknown) => changes.push(value)], useEffect() {}
  }}, {document: {querySelectorAll() {throw new Error('Non deve leggere le selezioni bulk');}}});
  const tree = Modal({formId: 'detail-download', recordIds: [28]});
  const button = tree.props.children[0];
  assert.equal(button.props.children[1].props.children, 'Scarica allegati');
  assert.equal(button.props.children[1].props.className, undefined);
  button.props.onClick();
  assert.deepEqual(changes[0], [28]);
  const disabled = Modal({formId: 'detail-download', recordIds: [28], disabled: true});
  assert.equal(disabled.props.children[0].props.disabled, true);
});

test('aggiungi spesa dal dipendente mantiene la busta paga e il dipendente precompilato', () => {
  const Panel = load('NewExpensePanel', {
    react: {useState: (initial: unknown) => [initial, () => {}], useEffect() {}},
    'next/navigation': {useRouter: () => ({})},
    '@/components/ExpenseCreationSwitcher': {default: 'expense-creation'},
    '@/lib/flash': {flashParamNames: []}
  });
  const initialExpense = {expenseType: 'PAYROLL', employeeId: 7};
  const tree = Panel({categories: [], banks: [], paymentMethods: [], suppliers: [], initialExpense, initialOpen: true, showToolbar: false});
  const modal = tree.props.children[1];
  assert.equal(modal.props['aria-label'], 'Nuovo stipendio');
  const form = modal.props.children.props.children[1];
  assert.equal(form.props.initialExpense, initialExpense);
});

function actionGroups(tree: any) {
  const children = tree.props.children;
  const desktop = children.find((item: any) => item?.props.className?.includes('hidden-sm-down'));
  const mobile = children.find((item: any) => item?.props.className?.includes('hidden-sm-up'));
  const menu = children.find((item: any) => item?.type === 'detail-menu');
  const menuPrimary = menu.props.children.find((item: any) => item?.props.className === 'detail-actions-mobile-primary');
  return {
    desktop: desktop.props.children,
    mobile: mobile.props.children.map((item: any) => item.props.children),
    menuPrimary: menuPrimary.props.children.map((item: any) => item.props.children),
    menu,
  };
}

test('il dettaglio incasso può lasciare solo le azioni secondarie nel menu', () => {
  const Bar = load('DetailActionsBar', {'./DetailActionsMenu': {default: 'detail-menu'}});
  const copy = createElement('button', null, 'Copia');
  const {desktop, mobile, menuPrimary, menu} = actionGroups(Bar({primary: null, secondary: copy}));
  assert.equal(desktop.length + mobile.length + menuPrimary.length, 0);
  assert.equal(menu.props.desktop, true);
  assert.equal(menu.props.children.at(-1), copy);
});

test('la barra conserva azioni e stati tra pulsanti desktop e menu mobile, con switch esterno', () => {
  const Bar = load('DetailActionsBar', {'./DetailActionsMenu': {default: 'detail-menu'}});
  const primary = createElement('button', {disabled: true}, 'Aggiungi pagamento');
  const secondary = createElement('button', null, 'Scarica allegati');
  const controls = createElement('form', null, 'In corso / Sospeso');
  const tree = Bar({primary, secondary, controls});
  const {desktop, mobile, menuPrimary, menu} = actionGroups(tree);
  assert.equal(tree.props.children[0].props.children, controls);
  for (const actions of [desktop, mobile, menuPrimary]) assert.equal(actions[0].props.disabled, true);
  assert.equal(menu.props.desktop, true);
  assert.equal(menu.props.children.at(-1), secondary);
});

test('senza azioni secondarie il burger è riservato al mobile', () => {
  const Bar = load('DetailActionsBar', {'./DetailActionsMenu': {default: 'detail-menu'}});
  const tree = Bar({primary: 'Modifica, Aggiungi spesa, Elimina'});
  const {desktop, mobile, menuPrimary, menu} = actionGroups(tree);
  assert.equal(menu.props.desktop, false);
  assert.equal(desktop[0], menuPrimary[0]);
  assert.equal(mobile[0], menuPrimary[0]);
});

test('i pulsanti esterni usano btn-default e le stesse azioni nel burger mantengono btn-option', () => {
  const Bar = load('DetailActionsBar', {'./DetailActionsMenu': {default: 'detail-menu'}});
  const action = createElement('button', {className: 'btn btn-lg btn-option detail-actions-delete', disabled: true}, 'Elimina');
  const primary = createElement(Fragment, null, action);
  const tree = Bar({primary});
  const {desktop, mobile, menuPrimary} = actionGroups(tree);
  for (const actions of [desktop, mobile]) {
    assert.equal(actions[0].props.className, 'btn btn-lg btn-default detail-actions-delete');
    assert.equal(actions[0].props.disabled, true);
  }
  assert.equal(menuPrimary[0].props.className, 'btn btn-lg btn-option detail-actions-delete');
});

test('le azioni nei fragment mantengono ordine e corrispondenza tra barra e menu', () => {
  const Bar = load('DetailActionsBar', {'./DetailActionsMenu': {default: 'detail-menu'}});
  const primary = createElement(Fragment, null,
    createElement('button', {key: 'edit'}, 'Modifica'),
    createElement(Fragment, null,
      createElement('button', {key: 'copy'}, 'Copia'),
      createElement('button', {key: 'payment'}, 'Aggiungi pagamento')));
  const tree = Bar({primary});
  const {desktop, mobile, menuPrimary} = actionGroups(tree);
  for (const actions of [desktop, mobile, menuPrimary]) {
    assert.deepEqual(Array.from(actions, (item: any) => item.props.children), ['Modifica', 'Copia', 'Aggiungi pagamento']);
  }
});

test('employee state control stays before the burger and is not duplicated inside the mobile menu', () => {
  const Bar = load('DetailActionsBar', {'./DetailActionsMenu': {default: 'detail-menu'}});
  const control = createElement('form', {'data-test-state': true}, 'In corso / Sospeso');
  const picker = createElement('button', null, '2026');
  const tree = Bar({primary: createElement('button', null, 'Modifica'), controls: control, beforeMenu: picker, mobileMenuOnly: true, controlsOutsideMobileMenu: true});
  assert.equal(tree.props.children.at(-2), picker);
  assert.equal(tree.props.children.at(-1).type, 'detail-menu');
  assert.match(tree.props.className, /detail-actions-external-controls/);
  assert.equal(tree.props.children[0].props.className, 'detail-actions-controls');
  assert.equal(tree.props.children[0].props.children, control);
  const menu = tree.props.children.find((child: any) => child?.type === 'detail-menu');
  assert.equal(menu.props.children[0], null);
});
